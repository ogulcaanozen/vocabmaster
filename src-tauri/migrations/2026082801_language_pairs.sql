PRAGMA defer_foreign_keys = ON;

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Fresh installations pass through the same upgrade path so every database
-- ends with one canonical schema.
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

CREATE TABLE words_language_migration (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  word TEXT NOT NULL,
  definition TEXT,
  translation TEXT,
  part_of_speech TEXT,
  learning_language TEXT NOT NULL,
  translation_language TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(word, learning_language, translation_language)
);

CREATE TABLE srs_cards_language_migration (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  word_id INTEGER NOT NULL REFERENCES words_language_migration(id) ON DELETE CASCADE,
  ease_factor REAL DEFAULT 2.5,
  interval_days REAL DEFAULT 0,
  repetitions INTEGER DEFAULT 0,
  next_review DATETIME NOT NULL,
  last_reviewed DATETIME,
  status TEXT DEFAULT 'new'
);

CREATE TABLE generated_content_language_migration (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  word_id INTEGER NOT NULL REFERENCES words_language_migration(id) ON DELETE CASCADE,
  sentence TEXT NOT NULL,
  context TEXT,
  generated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE quiz_results_language_migration (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL,
  word_id INTEGER NOT NULL REFERENCES words_language_migration(id),
  question_type TEXT DEFAULT 'fill_blank',
  correct BOOLEAN,
  answered_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO words_language_migration (
  id,
  word,
  definition,
  translation,
  part_of_speech,
  learning_language,
  translation_language,
  created_at
)
SELECT
  id,
  word,
  definition,
  translation,
  part_of_speech,
  CASE
    WHEN (SELECT value FROM settings WHERE key = 'native_language') = 'English' THEN 'Turkish'
    ELSE 'English'
  END,
  CASE
    WHEN (SELECT value FROM settings WHERE key = 'native_language') = 'English' THEN 'English'
    ELSE 'Turkish'
  END,
  created_at
FROM words;

INSERT INTO srs_cards_language_migration
SELECT id, word_id, ease_factor, interval_days, repetitions, next_review, last_reviewed, status
FROM srs_cards;

INSERT INTO generated_content_language_migration
SELECT id, word_id, sentence, context, generated_at
FROM generated_content;

INSERT INTO quiz_results_language_migration
SELECT id, session_id, word_id, question_type, correct, answered_at
FROM quiz_results;

DROP TABLE quiz_results;
DROP TABLE generated_content;
DROP TABLE srs_cards;
DROP TABLE words;
ALTER TABLE words_language_migration RENAME TO words;
ALTER TABLE srs_cards_language_migration RENAME TO srs_cards;
ALTER TABLE generated_content_language_migration RENAME TO generated_content;
ALTER TABLE quiz_results_language_migration RENAME TO quiz_results;

INSERT OR IGNORE INTO settings (key, value)
SELECT
  'learning_language',
  CASE WHEN value = 'English' THEN 'Turkish' ELSE 'English' END
FROM settings
WHERE key = 'native_language';

INSERT OR IGNORE INTO settings (key, value)
SELECT
  'translation_language',
  CASE WHEN value = 'English' THEN 'English' ELSE 'Turkish' END
FROM settings
WHERE key = 'native_language';
