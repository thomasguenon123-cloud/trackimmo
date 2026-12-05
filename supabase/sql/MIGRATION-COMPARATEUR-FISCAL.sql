-- ═══════════════════════════════════════════════════════════════════════════
-- MIGRATION-COMPARATEUR-FISCAL.sql — THO-6, 03/12/2026
-- Le comparateur après impôt : votre tranche d'imposition, et ce que la fiche
-- d'un bien garde pour lui.
--
-- STATUT : JOUÉ par Thomas le 05/12/2026 (« Success. No rows returned »).
-- Vérifié en lecture le même jour : les deux colonnes, les trois contraintes
-- (définitions relues dans pg_constraint), aucune ligne remplie, et
-- get_my_preferences rend bien `tmi`.
-- ═══════════════════════════════════════════════════════════════════════════
--
-- POURQUOI. Le comparateur après impôt (fiche d'un bien › Finances) compare,
-- pour un bien détenu en propre, la location nue (micro-foncier ou réel) et
-- meublée (micro-BIC ou réel). Il a besoin :
--   · de VOTRE TRANCHE D'IMPOSITION (0, 11, 30, 41 ou 45 %), gardée dans vos
--     préférences : user_preferences.tmi ;
--   · de trois montants par bien : le loyer nu (quand il diffère du loyer
--     estimé de la fiche), le loyer meublé et le coût du mobilier :
--     biens.fiscalite (jsonb, trois clés : loyer_nu, loyer_meuble, mobilier).
--
-- TANT QUE CES COLONNES N'EXISTENT PAS, le comparateur s'affiche et calcule,
-- mais vos saisies ne valent que pour la séance : rien n'est envoyé pour elles
-- (sfFiscalColonneTmi, sfFiscalColonneBien, app.js).
--
-- CE QUE FAIT CE SCRIPT. Deux colonnes, vides sur l'existant, et trois
-- contraintes : une tranche du barème ou rien ; une fiscalité qui est un objet,
-- de taille bornée. Les droits et les règles d'accès couvrent les nouvelles
-- colonnes sans rien changer — vérifié en lecture le 03/12/2026 : droits
-- accordés sur les tables entières, règles biens_own_* et user_prefs_*
-- (chacun ne lit et n'écrit que ses lignes), règle restrictive compte_actif ;
-- déclencheurs inchangés (trg_biens_garde_is_test, trg_preferences_compte_actif).
--
-- ⚠️ La liste des tranches suit le barème de l'impôt sur le revenu. Si le
-- barème change de taux, cette contrainte et SF_FISCAL (app.js) changent
-- ensemble.
--
-- CE QU'IL NE FAIT PAS. Il ne modifie aucune donnée existante. Il se rejoue
-- sans dommage (aucun « drop »).
--
-- RETOUR EN ARRIÈRE, si besoin (⚠️ efface votre tranche et les saisies du
-- comparateur ; le reste de la plateforme n'en dépend pas) :
--   alter table public.user_preferences drop column if exists tmi;
--   alter table public.biens drop column if exists fiscalite;
--   notify pgrst, 'reload schema';
-- ═══════════════════════════════════════════════════════════════════════════

alter table public.user_preferences add column if not exists tmi numeric;
alter table public.biens add column if not exists fiscalite jsonb;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'user_preferences_tmi_bareme') then
    alter table public.user_preferences
      add constraint user_preferences_tmi_bareme
      check (tmi is null or tmi in (0, 11, 30, 41, 45));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'biens_fiscalite_objet') then
    alter table public.biens
      add constraint biens_fiscalite_objet
      check (fiscalite is null or jsonb_typeof(fiscalite) = 'object');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'biens_fiscalite_taille') then
    alter table public.biens
      add constraint biens_fiscalite_taille
      check (fiscalite is null or octet_length(fiscalite::text) <= 1000);
  end if;
end $$;

comment on column public.user_preferences.tmi is
  'Tranche marginale d''imposition, en % (comparateur après impôt, THO-6). NULL : non renseignée.';
comment on column public.biens.fiscalite is
  'Saisies du comparateur après impôt (THO-6) : loyer_nu, loyer_meuble, mobilier, en euros. NULL : rien de saisi.';

notify pgrst, 'reload schema';
