CREATE TABLE IF NOT EXISTS homepage_visit_counter (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  visits INTEGER NOT NULL DEFAULT 0 CHECK (visits >= 0)
);
INSERT OR IGNORE INTO homepage_visit_counter (id, visits) VALUES (1, 0);
