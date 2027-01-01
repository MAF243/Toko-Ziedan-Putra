#!/bin/sh
set -eu
psql --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" --set=ON_ERROR_STOP=1 --set=migrator_password="$MIGRATOR_PASSWORD" --set=app_password="$APP_DB_PASSWORD" <<'SQL'
SELECT format('CREATE ROLE optibiz_migrator LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE', :'migrator_password') \gexec
SELECT format('CREATE ROLE optibiz_app LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE', :'app_password') \gexec
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO optibiz_migrator;
GRANT USAGE ON SCHEMA public TO optibiz_app;
ALTER DEFAULT PRIVILEGES FOR ROLE optibiz_migrator IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO optibiz_app;
SQL
