#!/usr/bin/env bash
set -Eeuo pipefail

readonly TEST_DIRECTORY="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
readonly DATABASE_DIRECTORY="$(cd "${TEST_DIRECTORY}/../../../../../database/osm2pgsql/production" && pwd)"
work_directory="$(mktemp -d)"
trap 'pg_ctl --pgdata "${work_directory}/postgres" --mode fast stop >/dev/null 2>&1 || true; rm -rf -- "${work_directory}"' EXIT

initdb --pgdata "${work_directory}/postgres" --auth=trust --no-locale >/dev/null
pg_ctl --pgdata "${work_directory}/postgres" \
    --options="-c listen_addresses='' -k ${work_directory}" --wait start >/dev/null

export PGHOST="${work_directory}" PGDATABASE=postgres PGUSER="$(id -un)"
psql --no-psqlrc --set=ON_ERROR_STOP=1 <<'SQL'
CREATE SCHEMA osm_current;
CREATE TABLE osm_current.alpr_nodes (
    id bigint PRIMARY KEY, node_id bigint, latitude float, longitude float, geom text,
    tags jsonb, surveillance_type text, direction text, camera_direction text,
    osm_updated_at timestamptz NOT NULL, osm_version integer NOT NULL,
    changeset_id bigint, osm_user text, osm_uid bigint, source_replication_sequence bigint,
    source_timestamp timestamptz, published_at timestamptz NOT NULL
);
CREATE INDEX alpr_nodes_updated_index ON osm_current.alpr_nodes (osm_updated_at);
INSERT INTO osm_current.alpr_nodes (id, osm_version, osm_updated_at, published_at, tags)
SELECT i, 1 + i % 2, now() - i * interval '1 hour', now(), '{"operator":"Flock"}'
FROM generate_series(1, 50000) i;
SQL

sed -n '/^CREATE OR REPLACE VIEW osm_current.application_alpr_nodes AS$/,/^FROM osm_current.alpr_nodes;$/p' \
    "${DATABASE_DIRECTORY}/schema-base.sql" | psql --no-psqlrc --set=ON_ERROR_STOP=1

for pass in 1 2; do
    sed -n '/^CREATE INDEX CONCURRENTLY IF NOT EXISTS alpr_nodes_hotlist_index$/,/^ANALYZE osm_current\.alpr_nodes;$/p' \
        "${DATABASE_DIRECTORY}/schema.sql" | psql --no-psqlrc --set=ON_ERROR_STOP=1
done

psql --no-psqlrc --set=ON_ERROR_STOP=1 > "${work_directory}/plans" <<'PLANS_SQL'
BEGIN READ ONLY;
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '15s';

SELECT indexrelid::regclass AS index_name, indisvalid, pg_get_indexdef(indexrelid) AS definition
FROM pg_index
WHERE indrelid = 'osm_current.alpr_nodes'::regclass
ORDER BY index_name;

-- Default seven-day Hotlist. The first count also runs for pagination.
EXPLAIN (ANALYZE, BUFFERS, TIMING OFF)
SELECT count(*)
FROM osm_current.application_alpr_nodes
WHERE osm_version = 1 AND coalesce(osm_updated_at, created_at) >= now() - interval '7 days';

EXPLAIN (ANALYZE, BUFFERS, TIMING OFF)
SELECT count(*)
FROM osm_current.application_alpr_nodes
WHERE osm_version = 1 AND coalesce(osm_updated_at, created_at) >= now() - interval '7 days'
  AND (
      coalesce(tags->>'manufacturer', '') ILIKE '%flock%'
      OR coalesce(tags->>'brand', '') ILIKE '%flock%'
      OR coalesce(tags->>'operator', '') ILIKE '%flock%'
      OR lower(coalesce(tags->>'manufacturer:wikidata', tags->>'brand:wikidata', '')) = 'q108485435'
  );

EXPLAIN (ANALYZE, BUFFERS, TIMING OFF)
SELECT id, osm_id, latitude, longitude, tags, surveillance_type, osm_updated_at,
       osm_version, osm_changeset_id, osm_user, osm_uid, last_synced_at, created_at
FROM osm_current.application_alpr_nodes
WHERE osm_version = 1 AND coalesce(osm_updated_at, created_at) >= now() - interval '7 days'
ORDER BY coalesce(osm_updated_at, created_at) DESC, id DESC
LIMIT 25;

EXPLAIN (ANALYZE, BUFFERS, TIMING OFF)
SELECT count(*)
FROM osm_current.application_alpr_nodes
WHERE osm_version = 1
  AND coalesce(osm_updated_at, created_at) >= now() - interval '14 days'
  AND coalesce(osm_updated_at, created_at) < now() - interval '7 days';

EXPLAIN (ANALYZE, BUFFERS, TIMING OFF)
SELECT max(last_synced_at) FROM osm_current.application_alpr_nodes;

EXPLAIN (ANALYZE, BUFFERS, TIMING OFF)
SELECT coalesce(osm_updated_at, created_at)
FROM osm_current.application_alpr_nodes
WHERE osm_version = 1
ORDER BY coalesce(osm_updated_at, created_at) DESC
LIMIT 1;

ROLLBACK;
PLANS_SQL

grep -Eq 'Index (Only )?Scan .*using alpr_nodes_hotlist_index' "${work_directory}/plans"
grep -Eq 'Index (Only )?Scan .*using alpr_nodes_published_index' "${work_directory}/plans"
echo 'Hotlist indexes and query plans passed'
