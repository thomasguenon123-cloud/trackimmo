#!/usr/bin/env bash
# Éprouve MIGRATION-LOGEMENTS.sql sur un PostgreSQL jetable, aux tables et règles imitées :
#   bash test/sql/logements.sh
# Hors de `npm test` : il faut un PostgreSQL 15 ou plus sur la machine.
set -euo pipefail
ICI="$(cd "$(dirname "$0")/../.." && pwd)"; SQL="$ICI/supabase/sql/MIGRATION-LOGEMENTS.sql"
B="$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)"; D="$(mktemp -d)"; chmod 777 "$D"
QUI=(); [ "$(id -u)" = 0 ] && QUI=(runuser -u postgres --)
trap '"${QUI[@]}" "$B/pg_ctl" -D "$D/b" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$D"' EXIT
"${QUI[@]}" "$B/initdb" -D "$D/b" -U postgres -A trust >/dev/null
"${QUI[@]}" "$B/pg_ctl" -D "$D/b" -o "-k $D -c listen_addresses=''" -w start >/dev/null
P() { psql -h "$D" -U postgres -v ON_ERROR_STOP=1 -qAtX "$@"; }
A=11111111-1111-1111-1111-111111111111; Z=22222222-2222-2222-2222-222222222222; K=33333333-3333-3333-3333-333333333333
P <<EOF
create role anon; create role authenticated; create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as \$\$ select nullif(current_setting('essai.moi', true),'')::uuid \$\$;
grant usage on schema auth, public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
create table profiles(user_id uuid, status text);
create function set_updated_at() returns trigger language plpgsql as \$\$ begin new.updated_at = now(); return new; end \$\$;
create function sf_compte_actif() returns boolean language sql stable as \$\$ select exists(select 1 from public.profiles where user_id = auth.uid() and status='active') \$\$;
create table sci(id uuid primary key default gen_random_uuid(), user_id uuid);
create table biens(id uuid primary key default gen_random_uuid(), user_id uuid references auth.users on delete cascade, titre text);
create table locataires(id uuid primary key default gen_random_uuid(), user_id uuid, nom text, bien_id uuid references biens on delete set null);
alter table biens enable row level security; alter table locataires enable row level security;
create policy m on biens for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy m on locataires for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
insert into auth.users values ('$A'),('$Z'),('$K');
insert into profiles values ('$A','active'),('$Z','active'),('$K','blocked');
insert into biens(id,user_id,titre) values ('a0000000-0000-0000-0000-000000000001','$A','Immeuble'),('a0000000-0000-0000-0000-000000000002','$A','T2'),('b0000000-0000-0000-0000-000000000001','$Z','Autre'),('c0000000-0000-0000-0000-000000000001','$K','Bloque');
insert into locataires(id,user_id,nom,bien_id) values ('d0000000-0000-0000-0000-000000000001','$A','Un','a0000000-0000-0000-0000-000000000001');
EOF
etat() { P -c "select string_agg(table_name||'.'||column_name,',' order by table_name, column_name) from information_schema.columns where table_schema='public'" -c "select string_agg(conname||pg_get_constraintdef(oid),',' order by conname) from pg_constraint where connamespace='public'::regnamespace" -c "select string_agg(proname,',' order by proname) from pg_proc where pronamespace='public'::regnamespace" -c "select string_agg(tgname||tgrelid::regclass,',' order by tgname) from pg_trigger where not tgisinternal"; }
lignes() { P -c "select md5(string_agg(id::text||titre,'' order by id)) from biens" -c "select md5(string_agg(id::text||nom||bien_id,'' order by id)) from locataires"; }
AVANT="$(etat)"; LAV="$(lignes)"
P -f "$SQL" 2>/dev/null; UNE="$(etat)"; P -f "$SQL" 2>/dev/null
N=0; RATE=0
dit() { N=$((N+1)); if [ "$2" = "$3" ]; then echo "ok   $1"; else RATE=$((RATE+1)); echo "RATE $1 : attendu « ${3:0:160} », obtenu « ${2:0:160} »"; fi; }
dit "rejoué, il ne change rien" "$(etat)" "$UNE"
dit "aucune ligne existante modifiée" "$(lignes)" "$LAV"
moi() { P -c "set role authenticated" -c "set essai.moi='$1'" -c "$2" 2>&1 | awk '/ERROR/{e=$0} {d=$0} END{print e ? e : d}' || true; }
oui() { case "$(moi "$2" "$3")" in *ERROR*) dit "$1" refus accord;; *) dit "$1" accord accord;; esac; }
non() { local r; r="$(moi "$2" "$3")"; case "$r" in *ERROR*"$4"*) dit "$1" refus refus;; *) dit "$1" "$r" "refus ($4)";; esac; }
IM=a0000000-0000-0000-0000-000000000001; T2=a0000000-0000-0000-0000-000000000002; L1=e0000000-0000-0000-0000-000000000001; L2=e0000000-0000-0000-0000-000000000002; LO=d0000000-0000-0000-0000-000000000001
oui "deux logements dans un immeuble" $A "insert into logements(id,bien_id,nom) values ('$L1','$IM','Lot 1'),('$L2','$IM','Lot 2')"
non "pas de logement dans le bien d'un autre" $A "insert into logements(bien_id) values ('b0000000-0000-0000-0000-000000000001')" "row-level security"
non "ni déplacé dans le bien d'un autre" $A "update logements set bien_id='b0000000-0000-0000-0000-000000000001' where id='$L2'" "row-level security"
non "ni au nom d'un autre" $A "insert into logements(user_id,bien_id) values ('$Z','$IM')" "row-level security"
non "un compte bloqué n'écrit pas" $K "insert into logements(bien_id) values ('c0000000-0000-0000-0000-000000000001')" "row-level security"
dit "un autre compte n'en voit aucun" "$(moi $Z "select count(*) from logements")" 0
dit "le sien voit les deux" "$(moi $A "select count(*) from logements")" 2
moi $Z "delete from logements" >/dev/null; dit "un autre compte n'en supprime aucun" "$(P -c "select count(*) from logements")" 2
case "$(P -c "set role anon" -c "select count(*) from logements" 2>&1 || true)" in *"permission denied"*) dit "un visiteur n'a aucun droit" refus refus;; *) dit "un visiteur n'a aucun droit" accord refus;; esac
U="update logements set"
oui "une description complète" $A "$U acces='2e étage, porte gauche', identifiant_fiscal='123456789012', surface_habitable=41.5, pieces_principales=2, autres_parties='', chauffage='collectif', chauffage_repartition='Au compteur', eau_chaude='individuelle', servitude_residence_principale=false where id='$L1'"
dit "« aucun » reste distinct de « pas répondu »" "$(P -c "select (autres_parties = '')::text||(annexes is null)::text from logements where id='$L1'")" truetrue
non "surface nulle refusée" $A "$U surface_habitable=0 where id='$L1'" surface_bornee
non "zéro pièce refusé" $A "$U pieces_principales=0 where id='$L1'" pieces_bornees
non "chauffage inconnu refusé" $A "$U chauffage='gaz', chauffage_repartition=null where id='$L1'" chauffage_valide
non "répartition sans chauffage collectif refusée" $A "$U chauffage='individuel' where id='$L1'" chauffage_valide
non "répartition sans réponse sur l'eau chaude refusée" $A "$U eau_chaude=null, eau_chaude_repartition='Au compteur' where id='$L1'" eau_chaude_valide
non "DPE dit vérifié sans son numéro refusé" $A "$U dpe_origine='dpe', dpe_classe='D', dpe_date='2024-01-01' where id='$L1'" verifie_complet
non "non soumis avec une classe refusé" $A "$U dpe_non_soumis=true, dpe_classe='D' where id='$L1'" non_soumis_coherent
oui "DPE vérifié complet" $A "$U dpe_origine='dpe', dpe_classe='D', dpe_date='2024-01-01', dpe_numero='2459E0000000A' where id='$L1'"
oui "le locataire dans un logement de son bien" $A "update locataires set logement_id='$L1' where id='$LO'"
L3=e0000000-0000-0000-0000-000000000003; P -c "insert into logements(id,user_id,bien_id) values ('$L3','$A','$T2')"
non "jamais dans le logement d'un autre bien" $A "update locataires set logement_id='$L3' where id='$LO'" logement_du_bien
oui "changer de bien" $A "update locataires set bien_id='$T2' where id='$LO'"
dit "… retire l'ancien logement" "$(P -c "select logement_id is null from locataires where id='$LO'")" t
oui "changer de bien et de logement d'un coup" $A "update locataires set bien_id='$IM', logement_id='$L1' where id='$LO'"
dit "… garde le nouveau" "$(P -c "select logement_id='$L1' from locataires where id='$LO'")" t
oui "cotitulaires et réponses du bail" $A "update locataires set cotitulaires='[{\"nom\":\"Deux\"}]', bail='{\"charges\":\"forfait\"}' where id='$LO'"
non "cotitulaires : une liste" $A "update locataires set cotitulaires='{}' where id='$LO'" cotitulaires_liste
non "bail : un objet" $A "update locataires set bail='[]' where id='$LO'" bail_objet
oui "l'immeuble et ses parties communes" $A "update biens set habitat='collectif', regime_juridique='monopropriete', periode_construction='avant 1949', parties_communes='' where id='$IM'"
non "régime inconnu refusé" $A "update biens set regime_juridique='autre' where id='$IM'" immeuble_valide
moi $A "delete from logements where id='$L1'" >/dev/null
dit "logement supprimé : le locataire reste, sur son bien" "$(P -c "select (logement_id is null)::text||(bien_id='$IM')::text from locataires where id='$LO'")" truetrue
P -c "update locataires set logement_id='$L2' where id='$LO'" -c "delete from biens where id='$IM'"
dit "bien supprimé : ses logements partent, le locataire reste" "$(P -c "select (select count(*) from logements where bien_id='$IM')||':'||(select (bien_id is null and logement_id is null)::text from locataires where id='$LO')")" 0:true
P -c "insert into logements(user_id,bien_id) values ('$A','$T2')" -c "delete from auth.users where id='$A'"
dit "compte supprimé : ses logements aussi" "$(P -c "select count(*) from logements")" 0
sed -n '/^--   begin;/,/^--   commit;/p' "$SQL" | sed 's/^--   //' | P -f -
dit "le retour en arrière ne laisse rien" "$(etat)" "$AVANT"
echo "$((N-RATE)) justes sur $N"; [ "$RATE" = 0 ]
