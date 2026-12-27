-- ═══════════════════════════════════════════════════════════════════════════
-- MIGRATION-EMPRUNTEUR.sql — THO-197, point 14, 26/12/2026
-- La situation professionnelle de l'emprunteur en nom propre, pour le dossier banque.
--
-- STATUT : JOUÉ le 27/12/2026, par une session Claude Code et non par Thomas, qui l'a
-- délégué (migration « emprunteur »). Vérifié en lecture : la colonne présente, vide et sans
-- valeur par défaut, sa contrainte active, la ligne de la table inchangée (même empreinte avant
-- et après), les règles d'accès, les déclencheurs et les contraintes d'avant inchangés, le texte
-- joué identique à ce fichier, l'API au courant de la colonne, `get_my_preferences` qui la rend,
-- et rien de visible pour un visiteur.
-- Éprouvé d'abord sur un PostgreSQL jetable par test/sql/emprunteur.sh.
-- ═══════════════════════════════════════════════════════════════════════════
--
-- POURQUOI. Le dossier remis à la banque présente les associés d'une SCI (profession,
-- employeur, contrat). En nom propre, il ne disait rien de l'emprunteur : rien ne portait
-- ces trois informations, et les redemander à chaque dossier n'aurait pas de sens.
--
-- CE QUE FAIT CE SCRIPT, en une seule fois (tout, ou rien) : une colonne, vide.
--   · user_preferences.emprunteur : { profession, employeur, type_contrat }, les mêmes
--     noms que pour un associé (sci.associes).
--
-- CE QU'IL NE FAIT PAS. Aucune ligne ne change. Les règles d'accès de la table couvrent la
-- colonne : chacun ne lit et n'écrit que la sienne, et l'administrateur n'y a pas accès
-- (c'est pourquoi elle n'est pas dans `profiles`, qu'il peut lire). Il se rejoue sans
-- dommage. Tant qu'il n'est pas joué, l'application fonctionne : elle ne demande rien, et
-- la page de l'emprunteur dit ce qu'on sait déjà (nom, coordonnées, revenus).
--
-- RETOUR EN ARRIÈRE (⚠️ efface les situations saisies) :
--   begin;
--   alter table public.user_preferences drop column if exists emprunteur;
--   notify pgrst, 'reload schema';
--   commit;
-- ═══════════════════════════════════════════════════════════════════════════

begin;

alter table public.user_preferences add column if not exists emprunteur jsonb;
alter table public.user_preferences drop constraint if exists user_preferences_emprunteur_objet;
alter table public.user_preferences add constraint user_preferences_emprunteur_objet
  check (emprunteur is null or (jsonb_typeof(emprunteur) = 'object' and octet_length(emprunteur::text) <= 2000));

comment on column public.user_preferences.emprunteur is
  'Situation de l''emprunteur en nom propre, pour le dossier banque (THO-197) : profession, employeur, type_contrat. NULL : pas dite.';

notify pgrst, 'reload schema';

commit;
