-- ═══════════════════════════════════════════════════════════════════════════
-- MIGRATION-MAISON-ET-FRAIS.sql — THO-170 et THO-171, 23/12/2026
-- Le type de bien « Maison », et des frais d'agence qui savent s'ils sont
-- compris dans le prix affiché.
--
-- STATUT : JOUÉ le 24/12/2026, par une session Claude Code et non par Thomas,
-- qui l'a délégué (migration « maison_et_frais_agence_inclus »). Vérifié en
-- lecture : « Maison » admis, colonne présente et vide, toutes les fiches
-- inchangées (même empreinte avant et après sur leurs 40 colonnes d'avant),
-- et l'interface que lit le site connaît la colonne.
-- ═══════════════════════════════════════════════════════════════════════════
--
-- POURQUOI.
--   · Une maison de quatre pièces se rangeait en « T4+ », comme un
--     appartement. La base refuse tout type absent de sa liste
--     (biens_type_bien_check) : il faut l'y ajouter.
--   · Un prix affiché par une agence comprend déjà ses honoraires. La fiche les
--     ajoutait : une annonce à 490 000 €, dont 20 000 € d'honoraires, coûtait
--     510 000 €. La colonne `frais_agence_inclus` retient la réponse.
--
-- CE QUE FAIT CE SCRIPT, en une seule fois (tout, ou rien) :
--   · la liste des types admis, avec « Maison » en plus ;
--   · la colonne biens.frais_agence_inclus : vrai = compris dans le prix,
--     faux = en plus du prix, vide = pas de réponse (les fiches d'avant, dont
--     les frais continuent de s'ajouter : aucun total ne change tout seul).
--
-- TANT QU'IL N'EST PAS JOUÉ, l'application fonctionne comme avant : ni
-- « Maison », ni la case « Compris dans le prix affiché » ne se proposent, et
-- rien n'est envoyé pour eux (sfBiensV114, app.js). La présence de la colonne
-- répond pour les deux : ils arrivent dans la même transaction.
--
-- CE QU'IL NE FAIT PAS. Il ne modifie aucune fiche. Les droits et les règles
-- d'accès de la table couvrent la nouvelle colonne sans rien changer. Il se
-- rejoue sans dommage.
--
-- RETOUR EN ARRIÈRE, si besoin (⚠️ oublie quels frais étaient compris ; une
-- fiche rangée en « Maison » doit d'abord changer de type, sinon la dernière
-- commande refuse et rien n'est changé) :
--   begin;
--   alter table public.biens drop column if exists frais_agence_inclus;
--   alter table public.biens drop constraint if exists biens_type_bien_check;
--   alter table public.biens add constraint biens_type_bien_check
--     check (type_bien = any (array['Studio','T1','T2','T3','T4+','Immeuble','Parking','Autre']));
--   notify pgrst, 'reload schema';
--   commit;
-- ═══════════════════════════════════════════════════════════════════════════

begin;

alter table public.biens drop constraint if exists biens_type_bien_check;
alter table public.biens add constraint biens_type_bien_check
  check (type_bien = any (array['Studio','T1','T2','T3','T4+','Maison','Immeuble','Parking','Autre']));

alter table public.biens add column if not exists frais_agence_inclus boolean;

comment on column public.biens.frais_agence_inclus is
  'Les frais d''agence sont-ils compris dans le prix affiché ? (THO-170) Vrai : ils ne s''ajoutent pas au coût. NULL : pas de réponse, ils s''ajoutent comme avant.';

notify pgrst, 'reload schema';

commit;
