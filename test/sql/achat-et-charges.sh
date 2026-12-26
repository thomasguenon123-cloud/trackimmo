#!/usr/bin/env bash
# Éprouve MIGRATION-ACHAT-ET-CHARGES.sql sur un PostgreSQL jetable : bash test/sql/achat-et-charges.sh
set -euo pipefail
ICI="$(cd "$(dirname "$0")/../.." && pwd)"; SQL="$ICI/supabase/sql/MIGRATION-ACHAT-ET-CHARGES.sql"
B="$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)"; D="$(mktemp -d)"; chmod 777 "$D"
QUI=(); [ "$(id -u)" = 0 ] && QUI=(runuser -u postgres --)
trap '"${QUI[@]}" "$B/pg_ctl" -D "$D/b" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$D"' EXIT
"${QUI[@]}" "$B/initdb" -D "$D/b" -U postgres -A trust >/dev/null
"${QUI[@]}" "$B/pg_ctl" -D "$D/b" -o "-k $D -c listen_addresses=''" -w start >/dev/null
P() { psql -h "$D" -U postgres -v ON_ERROR_STOP=1 -qAtX "$@"; }
P -c "create table biens(id int primary key, titre text, prix_affiche numeric)" -c "create table charges_reelles(id int primary key, montant numeric, date_charge date not null,
  frequence text not null default 'Ponctuelle' check (frequence in ('Ponctuelle','Mensuelle','Trimestrielle','Annuelle')))" \
  -c "insert into biens values (1,'T2',168000)" -c "insert into charges_reelles values (1,455,'2026-04-15','Ponctuelle'),(2,126,'2026-03-15','Mensuelle')"
etat() { P -c "select string_agg(table_name||column_name,',' order by table_name,column_name) from information_schema.columns where table_schema='public'" \
  -c "select string_agg(conname||pg_get_constraintdef(oid),',' order by conname) from pg_constraint where connamespace='public'::regnamespace"; }
lignes() { P -c "select id,titre,prix_affiche from biens order by id" -c "select id,montant,date_charge,frequence from charges_reelles order by id"; }
N=0; RATE=0
dit() { N=$((N+1)); [ "$2" = "$3" ] && echo "ok   $1" || { RATE=$((RATE+1)); echo "RATE $1 : attendu « $3 », obtenu « $2 »"; }; }
passe() { P -c "begin; $1; rollback" >/dev/null 2>&1 && echo oui || echo non; }
AVANT="$(etat)"; LAV="$(lignes)"
P -f "$SQL" 2>/dev/null; UNE="$(etat)"; P -f "$SQL" 2>/dev/null
dit "rejoué, il ne change rien" "$(etat)" "$UNE"
dit "aucune ligne ne change" "$(lignes)" "$LAV"
dit "tout est vide" "$(P -c "select count(prix_achat)+count(date_achat) from biens" -c "select count(date_fin) from charges_reelles" | tr '\n' ' ')" "0 0 "
B1="update biens set"; C1="update charges_reelles set"
dit "un prix payé et sa date" "$(passe "$B1 prix_achat=155000.5, date_achat='2026-12-01'")" oui
for x in "prix_achat=0" "prix_achat=-1" "prix_achat='NaN'" "date_achat='0202-12-01'" "date_achat='infinity'"; do dit "refusé : $x" "$(passe "$B1 $x")" non; done
dit "une mensuelle s'arrête, même le premier jour" "$(passe "$C1 date_fin='2026-03-15' where id=2")" oui
dit "refusé : finir avant de commencer" "$(passe "$C1 date_fin='2026-03-14' where id=2")" non
dit "refusé : une ponctuelle avec une fin" "$(passe "$C1 date_fin='2026-12-31' where id=1")" non
dit "refusé : redevenir ponctuelle en gardant sa fin" "$(passe "$C1 date_fin='2026-12-31' where id=2; $C1 frequence='Ponctuelle' where id=2")" non
# Le retour en arrière écrit dans l'en-tête rend la base d'avant.
sed -n '/^-- RETOUR/,/^-- ═/p' "$SQL" | sed -n 's/^--   //p' | P -f - 2>/dev/null
dit "le retour en arrière rend la base d'avant" "$(etat)" "$AVANT"
echo "$((N-RATE))/$N"; [ "$RATE" = 0 ]
