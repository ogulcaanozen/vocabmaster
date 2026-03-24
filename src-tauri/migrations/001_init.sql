CREATE TABLE IF NOT EXISTS words (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  word TEXT NOT NULL UNIQUE,
  definition TEXT,
  translation TEXT,
  part_of_speech TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS srs_cards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  word_id INTEGER NOT NULL REFERENCES words(id) ON DELETE CASCADE,
  ease_factor REAL DEFAULT 2.5,
  interval_days REAL DEFAULT 0,
  repetitions INTEGER DEFAULT 0,
  next_review DATETIME NOT NULL,
  last_reviewed DATETIME,
  status TEXT DEFAULT 'new'
);

CREATE TABLE IF NOT EXISTS generated_content (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  word_id INTEGER NOT NULL REFERENCES words(id) ON DELETE CASCADE,
  sentence TEXT NOT NULL,
  context TEXT,
  generated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS quiz_results (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL,
  word_id INTEGER NOT NULL REFERENCES words(id),
  question_type TEXT DEFAULT 'fill_blank',
  correct BOOLEAN,
  answered_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Default settings
INSERT OR IGNORE INTO settings (key, value) VALUES ('native_language', 'Turkish');
INSERT OR IGNORE INTO settings (key, value) VALUES ('ollama_model', 'llama3.1');
INSERT OR IGNORE INTO settings (key, value) VALUES ('session_size', '10');
INSERT OR IGNORE INTO settings (key, value) VALUES ('quiz_size', '30');
