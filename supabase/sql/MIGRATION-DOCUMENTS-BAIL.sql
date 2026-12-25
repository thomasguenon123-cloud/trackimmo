-- ═══════════════════════════════════════════════════════════════════════════
-- MIGRATION-DOCUMENTS-BAIL.sql — THO-181 et THO-13, 25/12/2026
-- L'archive des documents que Stonefolio fabrique (quittance, reçu, lettre de
-- révision, puis bail et état des lieux), et la place de leur scan signé.
--
-- STATUT : JOUÉ le 25/12/2026, par une session Claude Code et non par Thomas,
-- qui l'a délégué (migration « documents_bail_archive »). Vérifié en lecture :
-- la table présente et vide, ses treize règles et son déclencheur actifs, ses cinq
-- règles d'accès, aucun droit pour un visiteur, les deux colonnes présentes et
-- vides, toutes les lignes inchangées (même empreinte avant et après sur `biens`,
-- `loyers_mensuels`, et sur les colonnes d'avant de `locataires` et de `sci`), le
-- texte joué identique à ce fichier, aucune alerte de sécurité nouvelle, et
-- l'interface que lit le site connaît la table et les colonnes.
-- Éprouvé d'abord sur un PostgreSQL 16 jetable, aux tables et règles imitées :
-- joué, rejoué, 29 essais (deux comptes, un compte bloqué, un visiteur), puis le retour
-- en arrière ci-dessous, qui ne laisse rien. La base réelle est en PostgreSQL 17.
-- ═══════════════════════════════════════════════════════════════════════════
--
-- CE QUE FAIT CE SCRIPT, en une seule fois (tout, ou rien) :
--   · une table neuve, `documents_bail` : une ligne par document fabriqué, avec son
--     PDF, les valeurs employées, la version du modèle et l'empreinte du fichier ;
--   · sur `locataires`, une colonne : le jour où le locataire a accepté de recevoir
--     ses quittances par e-mail (loi du 6 juillet 1989, art. 21 : accord exprès) ;
--   · sur `sci`, une colonne : la ville de son greffe, que ses courriers doivent
--     porter après « RCS » (code de commerce, art. R123-237).
--
-- DES RÈGLES EN BASE, parce qu'un acte en dépend :
--   · un document ne se modifie plus : seul son scan signé s'ajoute, se remplace ou
--     se retire. Le corriger, c'est le supprimer et en faire un autre ;
--   · « signé » exige un scan : pas de date de signature sans lui ;
--   · une seule quittance par locataire et par période ; des reçus, autant que de
--     paiements partiels ;
--   · un fichier est toujours rangé sous le compte et sous le document qui le désignent.
--
-- QUI Y ACCÈDE. Chaque compte voit ses documents et eux seuls, s'il est actif : les
-- mêmes règles que `locataires`. Aucune règle administrateur. Un visiteur non connecté
-- n'a aucun droit sur la table, contrairement aux droits que Supabase pose d'office.
--
-- LES FICHIERS vont dans l'espace privé `locataires-documents`, qui existe déjà, avec
-- ses règles, et que `admin-delete-user` vide avec le compte. Aucune fonction serveur
-- à remettre en service.
--
-- SUPPRIMER UN LOCATAIRE supprime ses documents, comme l'écran l'annonce déjà ; leurs
-- fichiers sont à effacer par l'application (le stockage ne suit pas les cascades).
-- Supprimer un BIEN laisse les documents, rattachés à leur locataire.
--
-- TANT QU'IL N'EST PAS JOUÉ, l'application fonctionne comme avant.
--
-- CE QU'IL NE FAIT PAS. Il ne modifie aucune ligne existante. La table arrive vide,
-- les deux colonnes aussi. Il se rejoue sans dommage.
--
-- RETOUR EN ARRIÈRE, si besoin (⚠️ efface la liste des documents archivés, les accords
-- et les villes de greffe saisis ; les PDF restent dans l'espace privé) :
--   begin;
--   drop table if exists public.documents_bail;
--   drop function if exists public.documents_bail_fige();
--   alter table public.locataires drop column if exists quittance_email_le;
--   alter table public.sci drop column if exists greffe_ville;
--   notify pgrst, 'reload schema';
--   commit;
-- ═══════════════════════════════════════════════════════════════════════════

begin;

-- ── 1. L'archive ──────────────────────────────────────────────────────────
create table if not exists public.documents_bail (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  locataire_id uuid not null references public.locataires(id) on delete cascade,
  bien_id uuid references public.biens(id) on delete set null,
  type text not null,
  date_document date not null,
  periode_debut date,
  periode_fin date,
  modele text not null,
  valeurs jsonb not null,
  pdf_path text not null,
  pdf_empreinte text not null,
  scan_path text,
  scan_ajoute_le timestamptz,
  signe_le date,
  created_at timestamptz not null default now(),

  constraint documents_bail_type_valide check (type = any (array['quittance','recu','lettre_revision',
    'bail','avenant','etat_des_lieux_entree','etat_des_lieux_sortie','inventaire'])),
  constraint documents_bail_date_plausible check (date_document between date '1990-01-01' and date '2100-01-01'),
  constraint documents_bail_periode_coherente check (
    (periode_debut is null) = (periode_fin is null) and (periode_debut is null or periode_debut <= periode_fin)
    and (type <> all (array['quittance','recu']) or periode_debut is not null)),
  constraint documents_bail_modele_taille check (char_length(modele) between 1 and 80),
  constraint documents_bail_valeurs_objet check (jsonb_typeof(valeurs) = 'object' and octet_length(valeurs::text) <= 200000),
  -- L'empreinte SHA-256 du PDF, en hexadécimal : elle dit si le fichier a changé.
  constraint documents_bail_empreinte_format check (pdf_empreinte ~ '^[0-9a-f]{64}$'),
  -- <compte>/<document>/<fichier>
  constraint documents_bail_pdf_range check (starts_with(pdf_path, user_id::text || '/' || id::text || '/') and char_length(pdf_path) between 75 and 300),
  constraint documents_bail_scan_range check (scan_path is null
    or (starts_with(scan_path, user_id::text || '/' || id::text || '/') and scan_path <> pdf_path and char_length(scan_path) between 75 and 300)),
  constraint documents_bail_signe_avec_scan check (
    (scan_path is null) = (scan_ajoute_le is null) and (scan_path is not null or signe_le is null)
    and (signe_le is null or signe_le between date '1990-01-01' and date '2100-01-01'))
);

create index if not exists documents_bail_user_idx on public.documents_bail (user_id);
create index if not exists documents_bail_locataire_idx on public.documents_bail (locataire_id);
create index if not exists documents_bail_bien_idx on public.documents_bail (bien_id);
create unique index if not exists documents_bail_une_quittance
  on public.documents_bail (locataire_id, periode_debut) where type = 'quittance';

-- ── 2. Un document ne bouge plus ──────────────────────────────────────────
-- Seuls le scan et sa signature changent ; `bien_id` ne peut que se vider (bien supprimé).
create or replace function public.documents_bail_fige()
returns trigger
language plpgsql
set search_path to ''
as $$
declare
  libres constant text[] := array['scan_path','scan_ajoute_le','signe_le','bien_id'];
begin
  if (to_jsonb(new) - libres) is distinct from (to_jsonb(old) - libres)
     or (new.bien_id is distinct from old.bien_id and new.bien_id is not null) then
    raise exception 'Un document archivé ne se modifie pas : supprimez-le et refaites-le.' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_documents_bail_fige on public.documents_bail;
create trigger trg_documents_bail_fige before update on public.documents_bail
  for each row execute function public.documents_bail_fige();

-- ── 3. Qui y accède ───────────────────────────────────────────────────────
alter table public.documents_bail enable row level security;
revoke all on public.documents_bail from anon, authenticated;
grant select, insert, update, delete on public.documents_bail to authenticated;

drop policy if exists documents_bail_own_select on public.documents_bail;
drop policy if exists documents_bail_own_insert on public.documents_bail;
drop policy if exists documents_bail_own_update on public.documents_bail;
drop policy if exists documents_bail_own_delete on public.documents_bail;
drop policy if exists compte_actif on public.documents_bail;

create policy documents_bail_own_select on public.documents_bail for select to authenticated
  using (user_id = (select auth.uid()));
-- Le locataire doit être à soi : une clé étrangère, elle, ne regarde pas à qui il est.
create policy documents_bail_own_insert on public.documents_bail for insert to authenticated
  with check (user_id = (select auth.uid())
    and exists (select 1 from public.locataires l where l.id = locataire_id and l.user_id = (select auth.uid())));
create policy documents_bail_own_update on public.documents_bail for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy documents_bail_own_delete on public.documents_bail for delete to authenticated
  using (user_id = (select auth.uid()));
create policy compte_actif on public.documents_bail as restrictive for all to authenticated
  using ((select public.sf_compte_actif())) with check ((select public.sf_compte_actif()));

comment on table public.documents_bail is
  'Documents fabriqués par Stonefolio (THO-181), figés. Fichiers : espace privé locataires-documents, <compte>/<document>/.';
comment on column public.documents_bail.signe_le is
  'Jour de la signature sur papier. Jamais sans le scan signé (scan_path).';

-- ── 4. Ce que les documents ont besoin de savoir ──────────────────────────
alter table public.locataires add column if not exists quittance_email_le date;
alter table public.locataires drop constraint if exists locataires_quittance_email_plausible;
alter table public.locataires add constraint locataires_quittance_email_plausible
  check (quittance_email_le is null or quittance_email_le between date '1990-01-01' and date '2100-01-01');
comment on column public.locataires.quittance_email_le is
  'Jour où le locataire a accepté expressément de recevoir ses quittances par e-mail (loi du 6 juillet 1989, art. 21). NULL : pas d''accord.';

alter table public.sci add column if not exists greffe_ville text;
alter table public.sci drop constraint if exists sci_greffe_ville_taille;
alter table public.sci add constraint sci_greffe_ville_taille
  check (greffe_ville is null or char_length(greffe_ville) between 1 and 80);
comment on column public.sci.greffe_ville is
  'Ville du greffe où la société est immatriculée : « RCS » suivi de cette ville sur ses courriers (code de commerce, art. R123-237).';

notify pgrst, 'reload schema';

commit;
