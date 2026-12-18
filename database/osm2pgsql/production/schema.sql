\set ON_ERROR_STOP on

\ir schema-base.sql

ALTER TABLE osm_current.alpr_nodes
    ALTER COLUMN osm_version SET NOT NULL,
    ALTER COLUMN osm_updated_at SET NOT NULL,
    ALTER COLUMN changeset_id SET NOT NULL,
    ALTER COLUMN osm_uid SET NOT NULL,
    ALTER COLUMN osm_user SET NOT NULL;

-- The application view exposes published_at as both created_at and last_synced_at.
CREATE INDEX CONCURRENTLY IF NOT EXISTS alpr_nodes_hotlist_index
    ON osm_current.alpr_nodes ((coalesce(osm_updated_at, published_at)) DESC, id DESC)
    WHERE osm_version = 1;

CREATE INDEX CONCURRENTLY IF NOT EXISTS alpr_nodes_published_index
    ON osm_current.alpr_nodes (published_at);

ANALYZE osm_current.alpr_nodes;

\ir moderation-indexes.sql

SELECT to_regclass('osm_history.application_changesets') IS NOT NULL AS has_moderation_changesets \gset
\if :has_moderation_changesets
\ir moderation-changesets.sql
\endif
