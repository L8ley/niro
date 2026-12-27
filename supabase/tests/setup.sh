# Sourced by the database tests. Starts a disposable PostgreSQL with every migration applied.
cd "$(dirname "${BASH_SOURCE[0]}")/.."
db=$(docker run --rm -d --network none -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine -c wal_level=logical)
trap 'docker stop "$db" >/dev/null' EXIT
for attempt in {1..30}; do
  if docker exec "$db" pg_isready -h localhost -U postgres >/dev/null; then break; fi
  sleep 1
done

sql() {
  docker exec -i "$db" psql -XqAt -U postgres -v ON_ERROR_STOP=1 "$@"
}

as() {
  sql -c "set role $1; set request.jwt.claim.sub = '$2'; $3"
}

denied() {
  if as "$@" 2>/dev/null; then
    echo "$1 should not be able to run: $3" >&2
    exit 1
  fi
}

# Stand in for the Supabase roles, auth and storage in this disposable database.
sql <<'SQL'
create role anon;
create role authenticated;
create role service_role bypassrls;
grant usage on schema public to anon, authenticated, service_role;
create publication supabase_realtime;
create schema auth;
grant usage on schema auth to anon, authenticated, service_role;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.jwt() returns jsonb language sql as $$ select '{}'::jsonb $$;
create schema storage;
grant usage on schema storage to anon, authenticated, service_role;
create table storage.buckets(id text primary key, name text not null, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects(bucket_id text, name text, owner_id text);
alter table storage.objects enable row level security;
grant all on storage.objects to anon, authenticated, service_role;
-- Imitate a bucket made in the dashboard: public, with a policy that allows everything.
insert into storage.buckets values ('chat-attachments', 'chat-attachments', true);
create policy "Public access" on storage.objects using (true) with check (true);
SQL
# Older projects, including production, give every role access to new tables. Newer ones don't.
if [[ ${is_new_project:-false} == false ]]; then
  sql -c "alter default privileges in schema public grant all on tables to service_role, authenticated, anon"
fi
cat migrations/*.sql | sql -c "set client_min_messages = warning" -f -
