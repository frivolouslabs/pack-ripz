-- Leaderboard: one row per 5-pack run. The server rolls every pull, so the totals are trusted.
CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY,
  ip TEXT NOT NULL,                 -- hashed, only for the runs-per-hour limit
  started_at INTEGER NOT NULL,      -- ms
  rips INTEGER NOT NULL DEFAULT 0,
  spent REAL NOT NULL DEFAULT 0,
  value REAL NOT NULL DEFAULT 0,
  best_value REAL,
  best_rarity TEXT,
  name TEXT,                        -- set when the player posts the run
  roi REAL,                         -- (value - spent) / spent, set with the name
  finished_at INTEGER               -- ms, set with the name
);
CREATE INDEX IF NOT EXISTS runs_board ON runs (finished_at, roi);
CREATE INDEX IF NOT EXISTS runs_ip ON runs (ip, started_at);
