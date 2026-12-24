#!/bin/sh
# Gives each service its own database and its own user. Safe to run again:
# what already exists is left alone, so adding a service here is enough.
set -eu

run_sql() {
  psql --username=postgres --quiet --no-psqlrc --set=ON_ERROR_STOP=1 "$@"
}

# Debezium only reads the write-ahead log; it owns nothing.
run_sql <<'SQL'
SELECT 'CREATE ROLE debezium LOGIN REPLICATION PASSWORD ''local'''
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'debezium') \gexec
SQL

for service in accounts notifications profiles friends scraps media communities chat events moderation apps staff; do
  run_sql --set=service="$service" <<'SQL'
SELECT format('CREATE ROLE %I LOGIN PASSWORD %L', :'service', 'local')
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = :'service') \gexec

SELECT format('CREATE DATABASE %I OWNER %I', :'service', :'service')
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = :'service') \gexec

-- By default every user can connect to every database.
SELECT format('REVOKE CONNECT ON DATABASE %I FROM PUBLIC', :'service') \gexec
SELECT format('GRANT CONNECT ON DATABASE %I TO debezium', :'service') \gexec
SQL
done
