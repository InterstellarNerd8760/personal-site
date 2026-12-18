-- Visitor counter. Increments on every page load (reloads included).
-- No personal data: just a single integer counter.
CREATE TABLE IF NOT EXISTS visitor_count (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  count INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);
