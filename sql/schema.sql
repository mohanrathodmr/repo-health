-- RepoHealth snapshot history schema (SQLite / PostgreSQL compatible).
--
-- The web app keeps history in the browser's localStorage by design.
-- This schema is for anyone who wants durable, queryable history instead:
-- feed it the JSON output of `repohealth owner/repo --json` (CLI) or the
-- web app's JSON export, one row per analysis.
--
-- Example (SQLite):
--   sqlite3 repohealth.db < sql/schema.sql

CREATE TABLE IF NOT EXISTS repositories (
    id          INTEGER PRIMARY KEY,
    full_name   TEXT NOT NULL UNIQUE,          -- e.g. 'facebook/react'
    owner       TEXT NOT NULL,
    name        TEXT NOT NULL,
    html_url    TEXT,
    description TEXT,
    license     TEXT,                          -- SPDX id, NULL if none
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS snapshots (
    id                 INTEGER PRIMARY KEY,
    repository_id      INTEGER NOT NULL REFERENCES repositories (id),
    analyzed_at        TEXT NOT NULL,          -- ISO-8601 UTC timestamp
    score_total        INTEGER NOT NULL CHECK (score_total BETWEEN 0 AND 100),
    grade              TEXT NOT NULL,          -- Excellent | Healthy | Fair | Needs attention | At risk
    stars              INTEGER NOT NULL DEFAULT 0,
    forks              INTEGER NOT NULL DEFAULT 0,
    open_issues        INTEGER NOT NULL DEFAULT 0,
    contributors_count INTEGER NOT NULL DEFAULT 0,
    archived           INTEGER NOT NULL DEFAULT 0,  -- 0/1 boolean
    is_fork            INTEGER NOT NULL DEFAULT 0,
    has_readme         INTEGER NOT NULL DEFAULT 0,
    readme_size        INTEGER NOT NULL DEFAULT 0,
    has_security_policy INTEGER NOT NULL DEFAULT 0,
    pushed_at          TEXT,
    source             TEXT NOT NULL DEFAULT 'cli'  -- cli | web | fixture
);

-- Per-category points for one snapshot (activity/community/issues/docs/hygiene).
CREATE TABLE IF NOT EXISTS snapshot_categories (
    snapshot_id INTEGER NOT NULL REFERENCES snapshots (id) ON DELETE CASCADE,
    category    TEXT NOT NULL,
    points      REAL NOT NULL,
    max_points  INTEGER NOT NULL,
    detail      TEXT,
    PRIMARY KEY (snapshot_id, category)
);

CREATE INDEX IF NOT EXISTS idx_snapshots_repo_time
    ON snapshots (repository_id, analyzed_at DESC);

-- Latest score per repository.
CREATE VIEW IF NOT EXISTS latest_scores AS
SELECT r.full_name, s.score_total, s.grade, s.analyzed_at, s.stars, s.forks
FROM snapshots s
JOIN repositories r ON r.id = s.repository_id
WHERE s.id = (
    SELECT id FROM snapshots
    WHERE repository_id = s.repository_id
    ORDER BY analyzed_at DESC, id DESC
    LIMIT 1
);

-- Score trend for one repository (bind :full_name in your client):
--   SELECT s.analyzed_at, s.score_total
--   FROM snapshots s JOIN repositories r ON r.id = s.repository_id
--   WHERE r.full_name = :full_name
--   ORDER BY s.analyzed_at;
