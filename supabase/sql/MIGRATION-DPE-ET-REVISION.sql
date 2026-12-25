-- ═══════════════════════════════════════════════════════════════════════════
-- MIGRATION-DPE-ET-REVISION.sql — THO-11 et THO-12, 24/12/2026
-- Le DPE d'un bien, son étage et son adresse ; la révision annuelle du loyer
-- d'un locataire, et l'adresse du bailleur pour la lettre.
--
-- STATUT : JOUÉ le 25/12/2026, par une session Claude Code et non par Thomas,
-- qui l'a délégué (migration « dpe_et_revision_du_loyer »). Vérifié en lecture :
-- les dix-sept colonnes présentes et vides, les dix-sept règles actives, toutes
-- les lignes inchangées (même empreinte avant et après sur les colonnes d'avant :
-- 41 sur `biens`, 34 sur `locataires`, 15 sur `user_preferences`), le texte joué
-- identique à ce fichier, et l'interface que lit le site connaît les colonnes.
-- ═══════════════════════════════════════════════════════════════════════════
--
-- POURQUOI UN SEUL SCRIPT. La hausse annuelle d'un loyer est interdite en classe
-- énergie F et G : la révision (THO-12) a besoin du DPE (THO-11). Un seul script,
-- donc une seule demande.
--
-- CE QUE FAIT CE SCRIPT, en une seule fois (tout, ou rien) :
--   · sur `biens`, onze colonnes : l'adresse, l'étage, et le DPE (classes énergie
--     et climat, date, numéro ADEME, dépenses annuelles et année de leurs prix,
--     d'où viennent ces informations, « non soumis au DPE ») ;
--   · sur `locataires`, cinq colonnes : la clause de révision du bail, le trimestre
--     et l'année de son indice, son jour de révision, et l'historique des révisions ;
--   · sur `user_preferences`, une colonne : l'adresse du bailleur.
--
-- DES RÈGLES EN BASE, parce qu'une décision légale en dépend :
--   · une classe va de A à G, et rien d'autre ;
--   · un logement « non soumis » n'a ni classe, ni date, ni numéro de DPE ;
--   · « vérifié sur le DPE » exige la classe, la date ET le numéro ADEME : c'est ce
--     qui autorise une hausse de loyer.
--
-- TANT QU'IL N'EST PAS JOUÉ, l'application fonctionne comme avant : rien de tout
-- cela ne se propose, et rien n'est envoyé (sfBiensV120, app.js). Une seule colonne,
-- `dpe_classe`, répond pour toutes : elles arrivent dans la même transaction.
--
-- CE QU'IL NE FAIT PAS. Il ne modifie aucune fiche, aucun locataire, aucun loyer.
-- Toutes les colonnes arrivent vides. Les droits et les règles d'accès des tables
-- les couvrent sans rien changer. Il se rejoue sans dommage.
--
-- RETOUR EN ARRIÈRE, si besoin (⚠️ efface les DPE, les adresses et l'historique des
-- révisions déjà saisis) :
--   begin;
--   alter table public.biens
--     drop column if exists adresse, drop column if exists etage,
--     drop column if exists dpe_classe, drop column if exists ges_classe,
--     drop column if exists dpe_date, drop column if exists dpe_numero,
--     drop column if exists dpe_depense_min, drop column if exists dpe_depense_max,
--     drop column if exists dpe_prix_energie, drop column if exists dpe_origine,
--     drop column if exists dpe_non_soumis;
--   alter table public.locataires
--     drop column if exists clause_revision, drop column if exists irl_trimestre,
--     drop column if exists irl_annee, drop column if exists revision_jour,
--     drop column if exists revisions;
--   alter table public.user_preferences drop column if exists adresse_bailleur;
--   notify pgrst, 'reload schema';
--   commit;
-- (Les règles partent avec leurs colonnes.)
-- ═══════════════════════════════════════════════════════════════════════════

begin;

-- ── 1. Le logement et son DPE ─────────────────────────────────────────────
alter table public.biens
  add column if not exists adresse text,
  add column if not exists etage smallint,
  add column if not exists dpe_classe text,
  add column if not exists ges_classe text,
  add column if not exists dpe_date date,
  add column if not exists dpe_numero text,
  add column if not exists dpe_depense_min numeric,
  add column if not exists dpe_depense_max numeric,
  add column if not exists dpe_prix_energie text,
  add column if not exists dpe_origine text,
  add column if not exists dpe_non_soumis boolean;

alter table public.biens
  drop constraint if exists biens_adresse_taille,
  drop constraint if exists biens_etage_borne,
  drop constraint if exists biens_dpe_classe_valide,
  drop constraint if exists biens_ges_classe_valide,
  drop constraint if exists biens_dpe_date_plausible,
  drop constraint if exists biens_dpe_numero_format,
  drop constraint if exists biens_dpe_depenses_bornees,
  drop constraint if exists biens_dpe_prix_energie_taille,
  drop constraint if exists biens_dpe_origine_valide,
  drop constraint if exists biens_dpe_non_soumis_coherent,
  drop constraint if exists biens_dpe_verifie_complet;

alter table public.biens
  add constraint biens_adresse_taille
    check (adresse is null or char_length(adresse) between 1 and 300),
  add constraint biens_etage_borne
    check (etage is null or etage between -5 and 150),
  add constraint biens_dpe_classe_valide
    check (dpe_classe is null or dpe_classe = any (array['A','B','C','D','E','F','G'])),
  add constraint biens_ges_classe_valide
    check (ges_classe is null or ges_classe = any (array['A','B','C','D','E','F','G'])),
  -- Le DPE existe depuis novembre 2006.
  add constraint biens_dpe_date_plausible
    check (dpe_date is null or dpe_date between date '2006-01-01' and date '2100-01-01'),
  -- 4 chiffres, 1 lettre, 7 chiffres, 1 lettre (la Corse peut écrire 2A ou 2B).
  add constraint biens_dpe_numero_format
    check (dpe_numero is null or dpe_numero ~ '^[0-9]{2}([0-9]{2}|2[AB])[A-Z][0-9]{7}[A-Z]$'),
  add constraint biens_dpe_depenses_bornees
    check ((dpe_depense_min is null or dpe_depense_min between 0 and 100000)
       and (dpe_depense_max is null or dpe_depense_max between 0 and 100000)
       and (dpe_depense_min is null or dpe_depense_max is null or dpe_depense_min <= dpe_depense_max)),
  add constraint biens_dpe_prix_energie_taille
    check (dpe_prix_energie is null or char_length(dpe_prix_energie) between 1 and 40),
  add constraint biens_dpe_origine_valide
    check (dpe_origine is null or dpe_origine = any (array['annonce','dpe'])),
  add constraint biens_dpe_non_soumis_coherent
    check (dpe_non_soumis is not true
        or (dpe_classe is null and ges_classe is null and dpe_date is null and dpe_numero is null
            and dpe_depense_min is null and dpe_depense_max is null)),
  add constraint biens_dpe_verifie_complet
    check (dpe_origine is distinct from 'dpe' or dpe_non_soumis is true
        or (dpe_classe is not null and dpe_date is not null and dpe_numero is not null));

comment on column public.biens.dpe_classe is
  'Classe énergie du DPE, de A à G (THO-11). Elle décide de la location (loi du 6 juillet 1989, art. 6) et de la révision du loyer (art. 17-1).';
comment on column public.biens.dpe_origine is
  'D''où viennent les informations du DPE : ''annonce'' (lues dans une annonce) ou ''dpe'' (vérifiées sur le document). NULL : saisies, sans plus.';
comment on column public.biens.dpe_non_soumis is
  'Vrai : le logement n''est pas soumis au DPE. NULL : non dit.';
comment on column public.biens.etage is
  'Étage du logement : 0 pour le rez-de-chaussée, négatif pour un sous-sol.';

-- ── 2. La révision annuelle du loyer ──────────────────────────────────────
alter table public.locataires
  add column if not exists clause_revision boolean,
  add column if not exists irl_trimestre smallint,
  add column if not exists irl_annee smallint,
  add column if not exists revision_jour text,
  add column if not exists revisions jsonb;

alter table public.locataires
  drop constraint if exists locataires_irl_trimestre_valide,
  drop constraint if exists locataires_irl_annee_valide,
  drop constraint if exists locataires_irl_complet,
  drop constraint if exists locataires_revision_jour_format,
  drop constraint if exists locataires_revisions_liste;

alter table public.locataires
  add constraint locataires_irl_trimestre_valide
    check (irl_trimestre is null or irl_trimestre between 1 and 4),
  add constraint locataires_irl_annee_valide
    check (irl_annee is null or irl_annee between 2002 and 2100),
  -- Un trimestre sans année, ou l'inverse, ne désigne aucun indice.
  add constraint locataires_irl_complet
    check ((irl_trimestre is null) = (irl_annee is null)),
  -- « MM-JJ » : le jour convenu au bail, quand ce n'est pas son anniversaire.
  add constraint locataires_revision_jour_format
    check (revision_jour is null or revision_jour ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'),
  add constraint locataires_revisions_liste
    check (revisions is null or (jsonb_typeof(revisions) = 'array' and octet_length(revisions::text) <= 20000));

comment on column public.locataires.clause_revision is
  'Le bail prévoit-il une révision annuelle du loyer ? (THO-12) Faux : jamais de révision en cours de bail. NULL : pas de réponse.';
comment on column public.locataires.revisions is
  'Historique des révisions du loyer (THO-12) : pour chacune, sa date, les deux loyers, les deux indices et le DPE du moment. Le locataire a trois ans pour contester.';

-- ── 3. L'adresse du bailleur, pour la lettre ──────────────────────────────
alter table public.user_preferences
  add column if not exists adresse_bailleur text;
alter table public.user_preferences
  drop constraint if exists user_preferences_adresse_bailleur_taille;
alter table public.user_preferences
  add constraint user_preferences_adresse_bailleur_taille
    check (adresse_bailleur is null or char_length(adresse_bailleur) between 1 and 300);

notify pgrst, 'reload schema';

commit;
