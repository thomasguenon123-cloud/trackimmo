-- ═══════════════════════════════════════════════════════════════════════════
-- MIGRATION-ACHAT-ET-CHARGES.sql — THO-197, points 1 et 4, 26/12/2026
-- Le prix réellement payé, la date d'achat, et la fin d'une charge qui se répète.
--
-- STATUT : JOUÉ le 26/12/2026, par une session Claude Code et non par Thomas, qui l'a
-- délégué (migration « prix_achat_et_fin_de_charge »). Vérifié en lecture : les trois colonnes
-- présentes, vides et sans valeur par défaut, leurs trois contraintes actives, toutes les lignes
-- inchangées (même empreinte avant et après sur `biens`, `charges_reelles`, `loyers_mensuels`,
-- `locataires`, `sci` et `simulations_credit`), les règles d'accès des deux tables et leurs
-- contraintes d'avant inchangées, le texte joué identique à ce fichier, l'API au courant des
-- colonnes et rien de visible pour un visiteur, aucune alerte de sécurité nouvelle.
-- Éprouvé d'abord sur un PostgreSQL jetable par test/sql/achat-et-charges.sh. La base réelle est en 17.
-- ═══════════════════════════════════════════════════════════════════════════
--
-- POURQUOI.
--   · Un bien acheté 155 000 € après négociation gardait le coût de l'annonce à
--     168 000 € : rien ne portait le prix payé, ni le jour de l'achat.
--   · Une charge « Mensuelle » ne comptait qu'une fois. Pour qu'elle compte chaque
--     mois, il faut pouvoir dire quand elle s'arrête, ou quand son montant change.
--
-- CE QUE FAIT CE SCRIPT, en une seule fois (tout, ou rien) : trois colonnes, vides.
--   · biens.prix_achat, biens.date_achat ;
--   · charges_reelles.date_fin : dernier jour où la charge court. Vide : elle court toujours.
--
-- CE QU'IL NE FAIT PAS. Il ne modifie ni fiche ni charge : aucun chiffre ne change tout
-- seul. Les règles d'accès des deux tables couvrent les nouvelles colonnes. Il se rejoue
-- sans dommage. Tant qu'il n'est pas joué, l'application fonctionne comme avant.
--
-- RETOUR EN ARRIÈRE (⚠️ efface les prix payés, dates d'achat et fins de charge saisis) :
--   begin;
--   alter table public.biens drop column if exists prix_achat, drop column if exists date_achat;
--   alter table public.charges_reelles drop column if exists date_fin;
--   notify pgrst, 'reload schema';
--   commit;
-- ═══════════════════════════════════════════════════════════════════════════

begin;

alter table public.biens
  add column if not exists prix_achat numeric,
  add column if not exists date_achat date;
alter table public.biens drop constraint if exists biens_prix_achat_borne;
alter table public.biens add constraint biens_prix_achat_borne
  check (prix_achat is null or (prix_achat > 0 and prix_achat <= 1000000000));
alter table public.biens drop constraint if exists biens_date_achat_plausible;
alter table public.biens add constraint biens_date_achat_plausible
  check (date_achat is null or (date_achat >= date '1950-01-01' and date_achat <= date '2100-01-01'));

alter table public.charges_reelles add column if not exists date_fin date;
alter table public.charges_reelles drop constraint if exists charges_reelles_date_fin_coherente;
alter table public.charges_reelles add constraint charges_reelles_date_fin_coherente
  check (date_fin is null or (frequence <> 'Ponctuelle' and date_fin >= date_charge));

comment on column public.biens.prix_achat is
  'Prix négocié avec le vendeur, puis payé (THO-197). NULL : pas dit, le prix de l''annonce sert. Mêmes frais d''agence compris ou non que prix_affiche.';
comment on column public.biens.date_achat is 'Jour de la signature de l''acte (THO-197). NULL : pas dit.';
comment on column public.charges_reelles.date_fin is
  'Dernier jour où une charge qui se répète court encore (THO-197). NULL : elle court toujours. Toujours NULL pour une charge ponctuelle.';

notify pgrst, 'reload schema';

commit;
