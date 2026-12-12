-- ═══════════════════════════════════════════════════════════════════════════
-- MIGRATION-PRET-REEL.sql — THO-5, v=109, 11/12/2026
-- La date de première échéance du prêt réel.
--
-- STATUT : À JOUER par Thomas dans l'éditeur SQL de Supabase
-- (résultat attendu : « Success. No rows returned »).
--
-- POURQUOI. Le prêt réel (THO-5) dérive de la simulation retenue du bien :
-- montant, taux et durée n'ont pas de copie — la simulation retenue reste la
-- seule source. Le seul champ nouveau du prêt réel est la date de sa première
-- échéance, que la simulation ne porte pas : c'est une donnée du prêt signé,
-- propre au bien. Sans elle, pas de date de fin, pas de tableau d'amortissement
-- situé dans le temps, pas d'intérêts d'année civile pour la 2072.
--
-- CE QUE FAIT LE SCRIPT. Une seule colonne, nullable, sur public.biens —
-- aucun backfill (un bien sans prêt signé n'a pas de date), aucun changement
-- de policy (les policies RLS existantes de biens s'appliquent telles quelles),
-- aucun déclencheur. Les lectures de biens utilisent déjà select('*') : la
-- colonne arrive dans l'application sans autre modification. L'écran la
-- détecte au démarrage : tant que la migration n'est pas jouée, il s'affiche
-- et dit que la date ne peut pas encore être enregistrée (dégradation
-- gracieuse, même procédé que les colonnes de la v=99 des simulations).
--
-- VÉRIFICATION APRÈS JEU (lecture seule) :
--   select column_name, data_type, is_nullable
--   from information_schema.columns
--   where table_schema='public' and table_name='biens'
--     and column_name='date_premiere_echeance';
-- (attendu : une ligne, date, YES)
--
-- ROLLBACK (retour arrière complet — la colonne ne porte que la date, aucune
-- autre donnée n'y est écrite) :
--   alter table public.biens drop column if exists date_premiere_echeance;
-- ═══════════════════════════════════════════════════════════════════════════

begin;

alter table public.biens
  add column if not exists date_premiere_echeance date;

comment on column public.biens.date_premiere_echeance is
  'THO-5 (v=109) : date de la première échéance du prêt réel du bien. '
  'Le prêt réel dérive de la simulation retenue (montant, taux, durée) ; '
  'cette date lui donne sa place dans le temps (fin du prêt, intérêts par '
  'année civile). Nullable : un bien sans prêt signé n''a pas de date.';

commit;
