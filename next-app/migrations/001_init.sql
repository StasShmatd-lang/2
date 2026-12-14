-- One row per tree (event). Small: settings + last effect + a revision counter
-- that changes on every edit, so the hall screen can poll cheaply.
CREATE TABLE IF NOT EXISTS trees (
  id TEXT PRIMARY KEY,
  host_hash TEXT NOT NULL,
  settings JSONB NOT NULL,
  fx JSONB NOT NULL DEFAULT '{}'::jsonb,
  rev BIGINT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS trees_updated_at_idx ON trees (updated_at);

-- Every guest photo is its own row (never a JSON array inside the tree),
-- so 100 people uploading at the same second never overwrite each other.
CREATE TABLE IF NOT EXISTS photos (
  id TEXT PRIMARY KEY,
  tree_id TEXT NOT NULL REFERENCES trees(id) ON DELETE CASCADE,
  device TEXT NOT NULL,
  name TEXT NOT NULL,
  wish TEXT NOT NULL DEFAULT '',
  frame TEXT NOT NULL DEFAULT 'gold',
  img BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS photos_tree_idx ON photos (tree_id, created_at);
CREATE INDEX IF NOT EXISTS photos_device_idx ON photos (tree_id, device);

CREATE TABLE IF NOT EXISTS rate_limits (
  bucket_key TEXT PRIMARY KEY,
  hits INT NOT NULL,
  reset_at TIMESTAMPTZ NOT NULL
);
