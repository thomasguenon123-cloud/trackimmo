#!/usr/bin/env bash
# Éprouve MIGRATION-EMPRUNTEUR.sql sur un PostgreSQL jetable : bash test/sql/emprunteur.sh
set -euo pipefail
ICI="$(cd "$(dirname "$0")/../.." && pwd)"; SQL="$ICI/supabase/sql/MIGRATION-EMPRUNTEUR.sql"
B="$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)"; D="$(mktemp -d)"; chmod 777 "$D"
QUI=(); [ "$(id -u)" = 0 ] && QUI=(runuser -u postgres --)
trap '"${QUI[@]}" "$B/pg_ctl" -D "$D/b" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$D"' EXIT
"${QUI[@]}" "$B/initdb" -D "$D/b" -U postgres -A trust >/dev/null
"${QUI[@]}" "$B/pg_ctl" -D "$D/b" -o "-k $D -c listen_addresses=''" -w start >/dev/null
P() { psql -h "$D" -U postgres -v ON_ERROR_STOP=1 -qAtX "$@"; }
# La table et sa règle d'accès, comme en base : chacun la sienne, l'administrateur compris.
P -c "create role authenticated" -c "create table user_preferences(user_id text primary key, tmi numeric)" \
  -c "alter table user_preferences enable row level security" \
  -c "create policy prefs on user_preferences to authenticated using (user_id = current_setting('banc.moi', true)) with check (user_id = current_setting('banc.moi', true))" \
  -c "grant select, update on user_preferences to authenticated" -c "insert into user_preferences values ('a', 30), ('b', null)"
etat() { P -c "select string_agg(table_name||column_name,',' order by table_name,column_name) from information_schema.columns where table_schema='public'" \
  -c "select string_agg(conname||pg_get_constraintdef(oid),',' order by conname) from pg_constraint where connamespace='public'::regnamespace"; }
lignes() { P -c "select user_id, tmi from user_preferences order by user_id"; }
N=0; RATE=0
dit() { N=$((N+1)); [ "$2" = "$3" ] && echo "ok   $1" || { RATE=$((RATE+1)); echo "RATE $1 : attendu « $3 », obtenu « $2 »"; }; }
passe() { P -c "begin; $1; rollback" >/dev/null 2>&1 && echo oui || echo non; }
AVANT="$(etat)"; LAV="$(lignes)"
P -f "$SQL" 2>/dev/null; UNE="$(etat)"; P -f "$SQL" 2>/dev/null
dit "rejoué, il ne change rien" "$(etat)" "$UNE"
dit "aucune ligne ne change" "$(lignes)" "$LAV"
dit "tout est vide" "$(P -c "select count(emprunteur) from user_preferences")" 0
U="update user_preferences set emprunteur ="
dit "une situation se garde" "$(passe "$U '{\"profession\":\"Infirmière\",\"employeur\":\"\",\"type_contrat\":\"CDI\"}'")" oui
for x in "'[]'" "'\"texte\"'" "'3'" "jsonb_build_object('profession', repeat('x', 2100))"; do dit "refusé : ${x:0:40}" "$(passe "$U $x")" non; done
P -c "$U '{\"profession\":\"A\"}' where user_id='a'"
moi() { P -c "begin; set local role authenticated; set local banc.moi = '$1'; $2; commit"; }
dit "témoin : on lit la sienne" "$(moi a "select count(*) from user_preferences where emprunteur is not null")" 1
dit "chacun ne lit que la sienne" "$(moi b "select count(*) from user_preferences where emprunteur is not null")" 0
dit "et ne change que la sienne" "$(moi b "with x as ($U '{}' where user_id='a' returning 1) select count(*) from x")" 0
sed -n '/^-- RETOUR/,/^-- ═/p' "$SQL" | sed -n 's/^--   //p' | P -f - 2>/dev/null
dit "le retour en arrière rend la base d'avant" "$(etat)" "$AVANT"
echo "$((N-RATE))/$N"; [ "$RATE" = 0 ]
