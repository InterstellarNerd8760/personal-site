-- Bloom chat ratings. No IP, name, email, or other personal data.
CREATE TABLE IF NOT EXISTS ratings (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  session_id TEXT NOT NULL,
  rated_at TEXT NOT NULL,
  received_at TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'chat_playground',
  model_id TEXT NOT NULL,
  parent_repo TEXT,
  parent_revision TEXT,
  parent_sha TEXT,
  prompt TEXT NOT NULL,
  response TEXT,
  thumb TEXT,
  temperature REAL,
  max_length INTEGER,
  label TEXT,
  chosen TEXT,
  rejected TEXT,
  a TEXT,
  b TEXT,
  left_side TEXT,
  right_side TEXT,
  winner TEXT,
  task_type TEXT,
  human_answer TEXT,
  payload TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ratings_rated_at ON ratings(rated_at);
CREATE INDEX IF NOT EXISTS ratings_session ON ratings(session_id);
CREATE INDEX IF NOT EXISTS ratings_kind ON ratings(kind);

CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT NOT NULL,
  window TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY (key, window, window_start)
);
