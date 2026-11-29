#!/usr/bin/env bash
set -euo pipefail
container="toeic-benchmark-$$"
trap 'docker rm -f "$container" >/dev/null 2>&1 || true' EXIT
docker run --rm -d --name "$container" -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine >/dev/null
sql() { docker exec -i "$container" psql -q -v ON_ERROR_STOP=1 -U postgres "$@"; }
for ((attempt=0; attempt<40; attempt++)); do
  if docker exec "$container" pg_isready -q -h 127.0.0.1 -U postgres; then break; fi
  sleep 0.25
done
sql <<'SQL'
create role authenticated;
create role anon;
create role service_role;
create schema auth;
create table auth.users(id uuid primary key, raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql as
$$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
SQL
node --input-type=module -e "import {storageFixture} from './tests/storage-fixture.mjs'; process.stdout.write(storageFixture)" | sql
for migration in supabase/migrations/*.sql; do
  if [[ "$migration" == *01600_hardening.sql ]]; then continue; fi
  sql < "$migration"
done
sql < tests/benchmark-mvp-fixture.sql
measure() {
  sql <<'SQL'
set request.jwt.claim.sub='42000000-0000-4000-8000-000000000001';
set role authenticated;
\echo learner dashboard vocabulary_stats
explain (analyze,buffers,summary) select public.vocabulary_stats();
\echo vocabulary catalog filtered
explain (analyze,buffers,summary) select count(*) from public.vocabulary_catalog('','topic-7','B1');
\echo question editorial queue
explain (analyze,buffers,summary) select public.question_queue();
\echo admin dashboard report
explain (analyze,buffers,summary) select public.admin_metrics(30,'day','all');
reset role;
\echo reading completion report date predicate
explain (analyze,buffers,summary) select count(*) from toeic.reading_progress
 where completed_at>=current_date-30 and completed_at<current_date;
\echo question part topic difficulty predicate
explain (analyze,buffers,summary) select count(*) from toeic.question_versions
 where part=5 and lower(topic)='topic-7' and difficulty=3;
SQL
}
echo '--- baseline ---'
measure
sql < supabase/migrations/20261128001600_hardening.sql
sql -c 'analyze'
echo '--- hardened ---'
measure
