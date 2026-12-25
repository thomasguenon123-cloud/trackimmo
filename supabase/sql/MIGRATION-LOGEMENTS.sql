-- ═══════════════════════════════════════════════════════════════════════════
-- MIGRATION-LOGEMENTS.sql — THO-182, THO-185 et THO-186, 25/12/2026
-- Le logement loué, distinct du bien : ce que le bail exige et que Stonefolio ne
-- sait pas encore. Un appartement a un logement, un immeuble en a plusieurs.
--
-- STATUT : JOUÉ le 25/12/2026, par une session Claude Code et non par Thomas, qui l'a
-- délégué (migration « logements_du_bien »). Vérifié en lecture : la table présente et vide,
-- ses dix-sept règles, ses cinq règles d'accès, ses deux déclencheurs actifs, aucun droit pour un
-- visiteur (refus constaté de l'extérieur), les neuf colonnes présentes et vides, toutes les
-- lignes inchangées (même empreinte avant et après sur `biens`, `locataires`, `sci` et
-- `loyers_mensuels`), le texte joué identique à ce fichier, aucune alerte de sécurité nouvelle.
-- Éprouvé d'abord sur un PostgreSQL 16 jetable par test/sql/logements.sh. La base réelle est en 17.
-- ═══════════════════════════════════════════════════════════════════════════
--
-- D'OÙ VIENNENT LES QUESTIONS : du contrat type en vigueur depuis le 01/10/2026, parties I
-- et II (docs/textes-officiels/contrat-type-vide.txt et contrat-type-meuble.txt).
--
-- CE QU'IL FAIT, en une seule fois (tout, ou rien) :
--   · une table neuve, `logements` : une ligne par logement loué, rattachée à son bien ;
--   · sur `biens`, cinq colonnes : ce qui vaut pour tout l'immeuble, dit une seule fois ;
--   · sur `sci`, une colonne : la SCI est-elle familiale ? (loi de 1989, art. 13 ; note 1
--     du contrat type) ;
--   · sur `locataires`, trois colonnes : son logement, les autres titulaires du même bail,
--     et les réponses propres à ce bail en attendant qu'il soit fabriqué.
--
-- LE DPE. Pour un appartement ou une maison, il reste celui de la fiche du bien. Dans un
-- immeuble, chaque logement porte le sien, avec les mêmes règles.
--
-- VIDE N'EST PAS « AUCUN ». Une colonne vide (NULL) veut dire « pas répondu ». Pour les
-- parties annexes, les équipements et les parties communes, un texte de longueur zéro veut
-- dire « aucun », et c'est une réponse.
--
-- QUI Y ACCÈDE. Chaque compte voit ses logements et eux seuls, s'il est actif : les mêmes
-- règles que `locataires`. Aucune règle administrateur, aucun droit pour un visiteur.
--
-- SUPPRIMER UN BIEN supprime ses logements. Supprimer un logement garde son locataire, qui
-- n'a alors plus de logement. Aucun fichier n'est rangé ici.
--
-- CE QU'IL NE FAIT PAS. Il ne modifie aucune ligne existante. Il ne touche pas aux loyers :
-- un bien n'a toujours qu'un loyer par mois, ce que l'immeuble demandera de changer avec
-- l'application (THO-186). TANT QU'IL N'EST PAS JOUÉ, et après, le site en ligne fonctionne
-- comme avant. Il se rejoue sans dommage.
--
-- RETOUR EN ARRIÈRE, si besoin (⚠️ efface les descriptions saisies) :
--   begin;
--   drop trigger if exists trg_locataires_logement_suit on public.locataires;
--   drop function if exists public.locataires_logement_suit_le_bien();
--   alter table public.locataires drop constraint if exists locataires_logement_du_bien;
--   alter table public.locataires drop column if exists logement_id,
--     drop column if exists cotitulaires, drop column if exists bail;
--   drop table if exists public.logements;
--   alter table public.sci drop column if exists familiale;
--   alter table public.biens drop column if exists habitat, drop column if exists regime_juridique,
--     drop column if exists periode_construction, drop column if exists parties_communes,
--     drop column if exists acces_tic;
--   notify pgrst, 'reload schema';
--   commit;
-- ═══════════════════════════════════════════════════════════════════════════

begin;

-- ── 1. Le logement ────────────────────────────────────────────────────────
create table if not exists public.logements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  bien_id uuid not null references public.biens(id) on delete cascade,
  nom text,                                   -- « Appartement 2 » ; vide quand le bien n'en a qu'un
  acces text,                                 -- bâtiment, étage, porte
  identifiant_fiscal text,
  surface_habitable numeric,
  pieces_principales smallint,
  autres_parties text,
  equipements text,
  chauffage text,
  chauffage_repartition text,                 -- notes 4 et 5 (vide), 27 et 28 (meublé)
  eau_chaude text,
  eau_chaude_repartition text,
  annexes text,                               -- cave, parking, garage : à l'usage du seul locataire
  servitude_residence_principale boolean,     -- code de l'urbanisme, art. L. 151-14-1
  dpe_classe text, ges_classe text, dpe_date date, dpe_numero text,
  dpe_depense_min numeric, dpe_depense_max numeric, dpe_prix_energie text,
  dpe_origine text, dpe_non_soumis boolean,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- Sert à vérifier qu'un locataire est bien logé dans le bien qu'il loue (partie 4).
  constraint logements_avec_son_bien unique (id, bien_id),
  constraint logements_tailles check (
    (nom is null or char_length(nom) between 1 and 80)
    and (acces is null or char_length(acces) between 1 and 200)
    and (identifiant_fiscal is null or char_length(identifiant_fiscal) between 5 and 30)
    and (autres_parties is null or char_length(autres_parties) <= 500)
    and (equipements is null or char_length(equipements) <= 1000)
    and (annexes is null or char_length(annexes) <= 500)),
  constraint logements_surface_bornee check (surface_habitable is null or surface_habitable between 1 and 2000),
  constraint logements_pieces_bornees check (pieces_principales is null or pieces_principales between 1 and 30),
  -- Une répartition ne se dit que pour une production collective.
  constraint logements_chauffage_valide check (
    (chauffage is null or chauffage in ('individuel','collectif'))
    and (chauffage_repartition is null
      or (chauffage is not distinct from 'collectif' and char_length(chauffage_repartition) between 1 and 500))),
  constraint logements_eau_chaude_valide check (
    (eau_chaude is null or eau_chaude in ('individuelle','collective'))
    and (eau_chaude_repartition is null
      or (eau_chaude is not distinct from 'collective' and char_length(eau_chaude_repartition) between 1 and 500))),
  -- Les règles du DPE d'un bien, à l'identique (MIGRATION-DPE-ET-REVISION.sql).
  constraint logements_dpe_classes check (
    (dpe_classe is null or dpe_classe in ('A','B','C','D','E','F','G'))
    and (ges_classe is null or ges_classe in ('A','B','C','D','E','F','G'))),
  constraint logements_dpe_date_plausible check (dpe_date is null or dpe_date between date '2006-01-01' and date '2100-01-01'),
  constraint logements_dpe_numero_format check (dpe_numero is null or dpe_numero ~ '^[0-9]{2}([0-9]{2}|2[AB])[A-Z][0-9]{7}[A-Z]$'),
  constraint logements_dpe_depenses_bornees check (
    (dpe_depense_min is null or dpe_depense_min between 0 and 100000)
    and (dpe_depense_max is null or dpe_depense_max between 0 and 100000)
    and (dpe_depense_min is null or dpe_depense_max is null or dpe_depense_min <= dpe_depense_max)),
  constraint logements_dpe_prix_energie_taille check (dpe_prix_energie is null or char_length(dpe_prix_energie) between 1 and 40),
  constraint logements_dpe_origine_valide check (dpe_origine is null or dpe_origine in ('annonce','dpe')),
  constraint logements_dpe_verifie_complet check (dpe_origine is distinct from 'dpe' or dpe_non_soumis is true
    or (dpe_classe is not null and dpe_date is not null and dpe_numero is not null)),
  constraint logements_dpe_non_soumis_coherent check (dpe_non_soumis is not true
    or (dpe_classe is null and ges_classe is null and dpe_date is null and dpe_numero is null
      and dpe_depense_min is null and dpe_depense_max is null))
);

create index if not exists logements_user_idx on public.logements (user_id);
create index if not exists logements_bien_idx on public.logements (bien_id);

drop trigger if exists logements_set_updated_at on public.logements;
create trigger logements_set_updated_at before update on public.logements
  for each row execute function public.set_updated_at();

-- ── 2. Qui y accède ───────────────────────────────────────────────────────
alter table public.logements enable row level security;
revoke all on public.logements from anon, authenticated;
grant select, insert, update, delete on public.logements to authenticated;

drop policy if exists logements_own_select on public.logements;
drop policy if exists logements_own_insert on public.logements;
drop policy if exists logements_own_update on public.logements;
drop policy if exists logements_own_delete on public.logements;
drop policy if exists compte_actif on public.logements;

create policy logements_own_select on public.logements for select to authenticated
  using (user_id = (select auth.uid()));
-- Le bien doit être à soi : une clé étrangère, elle, ne regarde pas à qui il est.
create policy logements_own_insert on public.logements for insert to authenticated
  with check (user_id = (select auth.uid())
    and exists (select 1 from public.biens b where b.id = bien_id and b.user_id = (select auth.uid())));
create policy logements_own_update on public.logements for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
    and exists (select 1 from public.biens b where b.id = bien_id and b.user_id = (select auth.uid())));
create policy logements_own_delete on public.logements for delete to authenticated
  using (user_id = (select auth.uid()));
create policy compte_actif on public.logements as restrictive for all to authenticated
  using ((select public.sf_compte_actif())) with check ((select public.sf_compte_actif()));

comment on table public.logements is
  'Logement loué, rattaché à son bien (THO-182). NULL : pas répondu ; texte vide : aucun. DPE : seulement dans un immeuble.';

-- ── 3. Ce qui vaut pour tout l'immeuble, et la SCI ────────────────────────
alter table public.biens
  add column if not exists habitat text,
  add column if not exists regime_juridique text,
  add column if not exists periode_construction text,
  add column if not exists parties_communes text,
  add column if not exists acces_tic text;
alter table public.biens drop constraint if exists biens_immeuble_valide;
alter table public.biens add constraint biens_immeuble_valide check (
  (habitat is null or habitat in ('collectif','individuel'))
  and (regime_juridique is null or regime_juridique in ('monopropriete','copropriete'))
  and (periode_construction is null or char_length(periode_construction) between 1 and 40)
  and (parties_communes is null or char_length(parties_communes) <= 1000)
  and (acces_tic is null or char_length(acces_tic) <= 500));
comment on column public.biens.acces_tic is
  'Accès à la télévision et à internet dans l''immeuble (contrat type, II, E). NULL : pas répondu ; texte vide : aucun.';

alter table public.sci add column if not exists familiale boolean;
comment on column public.sci.familiale is
  'Société civile constituée exclusivement entre parents et alliés jusqu''au quatrième degré inclus (loi du 6 juillet 1989, art. 13). NULL : pas répondu.';

-- ── 4. Le locataire : son logement, les cotitulaires, les réponses du bail ─
alter table public.locataires
  add column if not exists logement_id uuid,
  add column if not exists cotitulaires jsonb,
  add column if not exists bail jsonb;
alter table public.locataires drop constraint if exists locataires_logement_du_bien;
-- Le logement est celui du bien loué, jamais celui d'un autre. Supprimé : le locataire reste.
alter table public.locataires add constraint locataires_logement_du_bien
  foreign key (logement_id, bien_id) references public.logements (id, bien_id)
  on delete set null (logement_id);
-- Changer de bien, ou le perdre parce qu'il est supprimé, c'est quitter son logement. Sans cette
-- règle, le locataire garderait la référence d'un logement disparu, et aucun autre bien ne l'accepterait.
create or replace function public.locataires_logement_suit_le_bien()
returns trigger
language plpgsql
set search_path to ''
as $$
begin
  if new.bien_id is distinct from old.bien_id and new.logement_id is not distinct from old.logement_id then
    new.logement_id := null;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_locataires_logement_suit on public.locataires;
create trigger trg_locataires_logement_suit before update of bien_id on public.locataires
  for each row execute function public.locataires_logement_suit_le_bien();
create index if not exists locataires_logement_idx on public.locataires (logement_id, bien_id);
alter table public.locataires drop constraint if exists locataires_cotitulaires_liste;
alter table public.locataires add constraint locataires_cotitulaires_liste
  check (cotitulaires is null or (jsonb_typeof(cotitulaires) = 'array' and octet_length(cotitulaires::text) <= 5000));
alter table public.locataires drop constraint if exists locataires_bail_objet;
alter table public.locataires add constraint locataires_bail_objet
  check (bail is null or (jsonb_typeof(bail) = 'object' and octet_length(bail::text) <= 20000));
comment on column public.locataires.cotitulaires is
  'Les autres titulaires du même bail (couple, colocation à bail unique) ; le premier est la ligne elle-même.';
comment on column public.locataires.bail is
  'Réponses propres à ce bail, en attendant le document. Le bail fabriqué garde les siennes dans documents_bail.valeurs.';

notify pgrst, 'reload schema';

commit;
