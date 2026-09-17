import type Database from '@tauri-apps/plugin-sql';
import { getDb, refreshAllWordMastery } from './database';
import { supabase } from './supabase';
import {
  ACHIEVEMENT_UNLOCKS_SETTING,
  mergeAchievementUnlocks,
  serializeAchievementUnlocks,
  parseAchievementUnlocks,
} from './achievements';

type JsonRecord = Record<string, unknown>;

interface LocalWordRow {
  id: number;
  sync_id: string;
  word: string;
  definition: string | null;
  translation: string | null;
  part_of_speech: string | null;
  learning_language: string;
  translation_language: string;
  created_at: string;
  updated_at: string;
  ease_factor: number | null;
  interval_days: number | null;
  repetitions: number | null;
  next_review: string | null;
  last_reviewed: string | null;
  status: string | null;
  easy_ever: number | null;
  learned_at: string | null;
}

interface LocalWord extends LocalWordRow {
  examples: string[];
}

interface RemoteVocabItem {
  id: string;
  user_id: string;
  learning_language: string;
  translation_language: string;
  normalized_word: string;
  payload: JsonRecord;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

interface LocalTombstone {
  sync_id: string;
  learning_language: string;
  translation_language: string;
  normalized_word: string;
  deleted_at: string;
}

interface LocalQuizRow {
  id: number;
  sync_id: string;
  session_id: string;
  word_sync_id: string | null;
  question_type: string;
  correct: number | boolean | null;
  answered_at: string;
  updated_at: string;
}

interface RemoteQuizEvent {
  id: string;
  user_id: string;
  word_id: string;
  session_id: string;
  question_type: string;
  correct: boolean;
  answered_at: string;
  updated_at: string;
}

interface LocalDeckRow {
  id: number;
  sync_id: string;
  name: string;
  learning_language: string;
  translation_language: string;
  created_at: string;
  updated_at: string;
}

interface LocalDeck extends LocalDeckRow {
  word_sync_ids: string[];
}

interface RemoteDeck {
  id: string;
  user_id: string;
  learning_language: string;
  translation_language: string;
  name: string;
  word_ids: string[];
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

interface RemotePreferences {
  user_id: string;
  payload: Record<string, string>;
  updated_at: string;
}

export interface CloudSyncSummary {
  uploaded: number;
  downloaded: number;
  deleted: number;
}

const SYNCED_PREFERENCE_KEYS = new Set([
  'learning_language',
  'translation_language',
  'native_language',
  'custom_english_words',
  'discovery_history_v1',
  'discovery_levels_v1',
  ACHIEVEMENT_UNLOCKS_SETTING,
]);

const CLOUD_BOUND_USER_KEY = 'cloud_bound_user_id';
const CLOUD_PREFERENCES_SYNCED_KEY = 'cloud_preferences_synced_once';

function naturalKey(learningLanguage: string, translationLanguage: string, word: string): string {
  return [
    learningLanguage.trim().toLocaleLowerCase(),
    translationLanguage.trim().toLocaleLowerCase(),
    word.normalize('NFKC').trim().toLocaleLowerCase(),
  ].join('\u001f');
}

function dateValue(value: string | null | undefined): number {
  if (!value) return 0;
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)
    ? `${value.replace(' ', 'T')}Z`
    : value;
  const parsed = Date.parse(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function stringValue(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function nullableString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function numberValue(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function booleanValue(value: unknown, fallback = false): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function syncError(context: string, error: { message?: string; code?: string; details?: string }): Error {
  const missingSchema = error.code === '42P01'
    || error.code === 'PGRST205'
    || error.message?.includes('schema cache');
  if (missingSchema) {
    return new Error(
      'The cloud schema is incomplete. Run every SQL file in supabase/migrations in filename order '
      + 'in the Supabase SQL Editor, then choose Sync now.',
    );
  }
  return new Error(`${context}: ${error.message ?? error.details ?? 'Unknown Supabase error'}`);
}

async function fetchAll<T>(table: 'vocab_items' | 'quiz_events' | 'decks', userId: string): Promise<T[]> {
  const rows: T[] = [];
  const pageSize = 500;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from(table)
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) throw syncError(`Could not read ${table}`, error);
    const page = (data ?? []) as unknown as T[];
    rows.push(...page);
    if (page.length < pageSize) break;
  }
  return rows;
}

async function upsertRows(
  table: 'vocab_items' | 'quiz_events' | 'decks',
  rows: JsonRecord[],
): Promise<void> {
  for (let index = 0; index < rows.length; index += 100) {
    const { error } = await supabase
      .from(table)
      .upsert(rows.slice(index, index + 100), { onConflict: 'id' });
    if (error) throw syncError(`Could not update ${table}`, error);
  }
}

async function getInternalSetting(db: Database, key: string): Promise<string | null> {
  const rows = await db.select<{ value: string }[]>(
    'SELECT value FROM settings WHERE key = ?',
    [key],
  );
  return rows[0]?.value ?? null;
}

async function setInternalSetting(db: Database, key: string, value: string): Promise<void> {
  await db.execute(
    'INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, ?)',
    [key, value, new Date().toISOString()],
  );
}

async function ensureLocalSyncIds(db: Database): Promise<void> {
  const words = await db.select<Array<{ id: number }>>(
    "SELECT id FROM words WHERE sync_id IS NULL OR trim(sync_id) = ''",
  );
  for (const word of words) {
    await db.execute('UPDATE words SET sync_id = ? WHERE id = ?', [crypto.randomUUID(), word.id]);
  }

  const quizRows = await db.select<Array<{ id: number }>>(
    "SELECT id FROM quiz_results WHERE sync_id IS NULL OR trim(sync_id) = ''",
  );
  for (const quiz of quizRows) {
    await db.execute(
      'UPDATE quiz_results SET sync_id = ? WHERE id = ?',
      [crypto.randomUUID(), quiz.id],
    );
  }

  const decks = await db.select<Array<{ id: number }>>(
    "SELECT id FROM decks WHERE sync_id IS NULL OR trim(sync_id) = ''",
  );
  for (const deck of decks) {
    await db.execute('UPDATE decks SET sync_id = ? WHERE id = ?', [crypto.randomUUID(), deck.id]);
  }
}

async function readLocalWords(db: Database): Promise<LocalWord[]> {
  const rows = await db.select<LocalWordRow[]>(
    `SELECT w.*, sc.ease_factor, sc.interval_days, sc.repetitions, sc.next_review,
            sc.last_reviewed, sc.status, sc.easy_ever, sc.learned_at
     FROM words w
     LEFT JOIN srs_cards sc ON sc.word_id = w.id`,
  );
  const sentences = await db.select<Array<{ word_id: number; sentence: string }>>(
    'SELECT word_id, sentence FROM generated_content ORDER BY generated_at ASC, id ASC',
  );
  const examples = new Map<number, string[]>();
  for (const item of sentences) {
    const current = examples.get(item.word_id) ?? [];
    current.push(item.sentence);
    examples.set(item.word_id, current);
  }
  return rows.map((row) => ({ ...row, examples: examples.get(row.id) ?? [] }));
}

function localWordToRemote(local: LocalWord, userId: string): JsonRecord {
  return {
    id: local.sync_id,
    user_id: userId,
    learning_language: local.learning_language,
    translation_language: local.translation_language,
    normalized_word: local.word,
    payload: {
      word: local.word,
      definition: local.definition,
      translation: local.translation,
      partOfSpeech: local.part_of_speech,
      examples: local.examples,
      srs: {
        easeFactor: local.ease_factor ?? 2.5,
        intervalDays: local.interval_days ?? 0,
        repetitions: local.repetitions ?? 0,
        nextReview: local.next_review ?? new Date().toISOString(),
        lastReviewed: local.last_reviewed,
        status: local.status ?? 'new',
        easyEver: Boolean(local.easy_ever),
        learnedAt: local.learned_at,
      },
    },
    created_at: local.created_at,
    updated_at: local.updated_at,
    deleted_at: null,
  };
}

async function applyRemoteWord(
  db: Database,
  remote: RemoteVocabItem,
  existingId?: number,
): Promise<number> {
  const payload = remote.payload ?? {};
  const word = stringValue(payload.word, remote.normalized_word).trim();
  if (!word) throw new Error('Cloud vocabulary contains an empty word.');

  let wordId = existingId;
  if (wordId) {
    await db.execute(
      `UPDATE words SET word = ?, definition = ?, translation = ?, part_of_speech = ?,
       learning_language = ?, translation_language = ?, sync_id = ?, created_at = ?, updated_at = ?
       WHERE id = ?`,
      [
        word,
        nullableString(payload.definition),
        nullableString(payload.translation),
        nullableString(payload.partOfSpeech),
        remote.learning_language,
        remote.translation_language,
        remote.id,
        remote.created_at,
        remote.updated_at,
        wordId,
      ],
    );
  } else {
    const result = await db.execute(
      `INSERT INTO words
       (word, definition, translation, part_of_speech, learning_language,
        translation_language, sync_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        word,
        nullableString(payload.definition),
        nullableString(payload.translation),
        nullableString(payload.partOfSpeech),
        remote.learning_language,
        remote.translation_language,
        remote.id,
        remote.created_at,
        remote.updated_at,
      ],
    );
    wordId = result.lastInsertId as number;
  }

  const srs = payload.srs && typeof payload.srs === 'object'
    ? payload.srs as JsonRecord
    : {};
  const existingCards = await db.select<Array<{
    id: number;
    easy_ever: number;
    learned_at: string | null;
  }>>(
    `SELECT id, COALESCE(easy_ever, 0) AS easy_ever, learned_at
     FROM srs_cards WHERE word_id = ? ORDER BY id LIMIT 1`,
    [wordId],
  );
  const existingCard = existingCards[0];
  const easyEver = Boolean(existingCard?.easy_ever) || booleanValue(srs.easyEver);
  const remoteLearnedAt = nullableString(srs.learnedAt);
  const learnedAt = existingCard?.learned_at ?? remoteLearnedAt;
  const srsValues = [
    numberValue(srs.easeFactor, 2.5),
    numberValue(srs.intervalDays, 0),
    numberValue(srs.repetitions, 0),
    stringValue(srs.nextReview, new Date().toISOString()),
    nullableString(srs.lastReviewed),
    stringValue(srs.status, 'new'),
    easyEver ? 1 : 0,
    learnedAt,
  ];
  if (existingCard) {
    await db.execute(
      `UPDATE srs_cards SET ease_factor = ?, interval_days = ?, repetitions = ?,
       next_review = ?, last_reviewed = ?, status = ?, easy_ever = ?, learned_at = ?
       WHERE id = ?`,
      [...srsValues, existingCard.id],
    );
  } else {
    await db.execute(
      `INSERT INTO srs_cards
       (word_id, ease_factor, interval_days, repetitions, next_review, last_reviewed,
        status, easy_ever, learned_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [wordId, ...srsValues],
    );
  }

  await db.execute('DELETE FROM generated_content WHERE word_id = ?', [wordId]);
  const examples = Array.isArray(payload.examples) ? payload.examples : [];
  for (const example of examples) {
    if (typeof example === 'string' && example.trim()) {
      await db.execute(
        'INSERT INTO generated_content (word_id, sentence) VALUES (?, ?)',
        [wordId, example.trim()],
      );
    }
  }
  return wordId;
}

async function deleteLocalWord(db: Database, wordId: number): Promise<void> {
  const affectedDecks = await db.select<Array<{ deck_id: number }>>(
    'SELECT deck_id FROM deck_words WHERE word_id = ?',
    [wordId],
  );
  await db.execute('DELETE FROM deck_words WHERE word_id = ?', [wordId]);
  const updatedAt = new Date().toISOString();
  for (const deck of affectedDecks) {
    await db.execute('UPDATE decks SET updated_at = ? WHERE id = ?', [updatedAt, deck.deck_id]);
  }
  await db.execute('DELETE FROM generated_content WHERE word_id = ?', [wordId]);
  await db.execute('DELETE FROM srs_cards WHERE word_id = ?', [wordId]);
  await db.execute('DELETE FROM words WHERE id = ?', [wordId]);
}

async function syncVocabulary(
  db: Database,
  userId: string,
  remoteItems: RemoteVocabItem[],
): Promise<CloudSyncSummary> {
  const summary: CloudSyncSummary = { uploaded: 0, downloaded: 0, deleted: 0 };
  const localWords = await readLocalWords(db);
  const tombstones = await db.select<LocalTombstone[]>(
    "SELECT * FROM sync_tombstones WHERE entity_type = 'vocab_item'",
  );
  const localById = new Map(localWords.map((item) => [item.sync_id, item]));
  const localByNatural = new Map(localWords.map((item) => [
    naturalKey(item.learning_language, item.translation_language, item.word),
    item,
  ]));
  const readdedTombstones = new Set<string>();
  for (const tombstone of tombstones) {
    const key = naturalKey(
      tombstone.learning_language,
      tombstone.translation_language,
      tombstone.normalized_word,
    );
    const readdedWord = localByNatural.get(key);
    if (readdedWord && dateValue(readdedWord.updated_at) >= dateValue(tombstone.deleted_at)) {
      localById.delete(readdedWord.sync_id);
      readdedWord.sync_id = tombstone.sync_id;
      localById.set(readdedWord.sync_id, readdedWord);
      await db.execute(
        'UPDATE words SET sync_id = ? WHERE id = ?',
        [tombstone.sync_id, readdedWord.id],
      );
      readdedTombstones.add(tombstone.sync_id);
    }
  }
  const pendingTombstones = tombstones.filter(
    (item) => !readdedTombstones.has(item.sync_id),
  );
  const tombById = new Map(pendingTombstones.map((item) => [item.sync_id, item]));
  const tombByNatural = new Map(pendingTombstones.map((item) => [
    naturalKey(item.learning_language, item.translation_language, item.normalized_word),
    item,
  ]));
  const processedLocal = new Set<number>();
  const processedTombstones = new Set<string>();
  const removeTombstones = new Set<string>(readdedTombstones);
  const uploads: JsonRecord[] = [];

  for (const remote of remoteItems) {
    const key = naturalKey(
      remote.learning_language,
      remote.translation_language,
      remote.normalized_word,
    );
    const tombstone = tombById.get(remote.id) ?? tombByNatural.get(key);
    if (tombstone) {
      processedTombstones.add(tombstone.sync_id);
      if (!remote.deleted_at && dateValue(remote.updated_at) > dateValue(tombstone.deleted_at)) {
        await applyRemoteWord(db, remote);
        removeTombstones.add(tombstone.sync_id);
        summary.downloaded += 1;
      } else if (remote.deleted_at && dateValue(remote.updated_at) >= dateValue(tombstone.deleted_at)) {
        removeTombstones.add(tombstone.sync_id);
      } else {
        uploads.push({
          ...remote,
          id: remote.id,
          user_id: userId,
          updated_at: tombstone.deleted_at,
          deleted_at: tombstone.deleted_at,
        });
        removeTombstones.add(tombstone.sync_id);
        summary.uploaded += 1;
      }
      continue;
    }

    const local = localById.get(remote.id) ?? localByNatural.get(key);
    if (!local) {
      if (!remote.deleted_at) {
        await applyRemoteWord(db, remote);
        summary.downloaded += 1;
      }
      continue;
    }

    processedLocal.add(local.id);
    if (local.sync_id !== remote.id) {
      await db.execute('UPDATE words SET sync_id = ? WHERE id = ?', [remote.id, local.id]);
      local.sync_id = remote.id;
    }

    if (remote.deleted_at) {
      if (dateValue(remote.updated_at) >= dateValue(local.updated_at)) {
        await deleteLocalWord(db, local.id);
        summary.deleted += 1;
      } else {
        uploads.push(localWordToRemote(local, userId));
        summary.uploaded += 1;
      }
    } else if (dateValue(remote.updated_at) > dateValue(local.updated_at)) {
      await applyRemoteWord(db, remote, local.id);
      summary.downloaded += 1;
    } else if (dateValue(local.updated_at) > dateValue(remote.updated_at)) {
      uploads.push(localWordToRemote(local, userId));
      summary.uploaded += 1;
    }
  }

  for (const local of localWords) {
    if (!processedLocal.has(local.id)) {
      uploads.push(localWordToRemote(local, userId));
      summary.uploaded += 1;
    }
  }

  for (const tombstone of pendingTombstones) {
    if (processedTombstones.has(tombstone.sync_id)) continue;
    uploads.push({
      id: tombstone.sync_id,
      user_id: userId,
      learning_language: tombstone.learning_language,
      translation_language: tombstone.translation_language,
      normalized_word: tombstone.normalized_word,
      payload: { word: tombstone.normalized_word },
      created_at: tombstone.deleted_at,
      updated_at: tombstone.deleted_at,
      deleted_at: tombstone.deleted_at,
    });
    removeTombstones.add(tombstone.sync_id);
    summary.uploaded += 1;
  }

  await upsertRows('vocab_items', uploads);
  for (const syncId of removeTombstones) {
    await db.execute('DELETE FROM sync_tombstones WHERE sync_id = ?', [syncId]);
  }
  return summary;
}

async function readLocalDecks(db: Database): Promise<LocalDeck[]> {
  const decks = await db.select<LocalDeckRow[]>('SELECT * FROM decks');
  const memberships = await db.select<Array<{ deck_id: number; word_sync_id: string | null }>>(
    `SELECT dw.deck_id, w.sync_id AS word_sync_id
     FROM deck_words dw
     JOIN words w ON w.id = dw.word_id
     ORDER BY dw.added_at ASC`,
  );
  const wordIds = new Map<number, string[]>();
  for (const membership of memberships) {
    if (!membership.word_sync_id) continue;
    const current = wordIds.get(membership.deck_id) ?? [];
    current.push(membership.word_sync_id);
    wordIds.set(membership.deck_id, current);
  }
  return decks.map((deck) => ({
    ...deck,
    word_sync_ids: wordIds.get(deck.id) ?? [],
  }));
}

function localDeckToRemote(local: LocalDeck, userId: string): JsonRecord {
  return {
    id: local.sync_id,
    user_id: userId,
    learning_language: local.learning_language,
    translation_language: local.translation_language,
    name: local.name,
    word_ids: [...new Set(local.word_sync_ids)],
    created_at: local.created_at,
    updated_at: local.updated_at,
    deleted_at: null,
  };
}

async function applyRemoteDeck(
  db: Database,
  remote: RemoteDeck,
  existingId?: number,
): Promise<number> {
  const name = remote.name.normalize('NFKC').trim().replace(/\s+/g, ' ');
  if (!name) throw new Error('A cloud deck has an empty name.');

  let deckId = existingId;
  if (deckId) {
    await db.execute(
      `UPDATE decks
       SET sync_id = ?, name = ?, learning_language = ?, translation_language = ?,
           created_at = ?, updated_at = ?
       WHERE id = ?`,
      [
        remote.id,
        name,
        remote.learning_language,
        remote.translation_language,
        remote.created_at,
        remote.updated_at,
        deckId,
      ],
    );
  } else {
    const result = await db.execute(
      `INSERT INTO decks
       (sync_id, name, learning_language, translation_language, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        remote.id,
        name,
        remote.learning_language,
        remote.translation_language,
        remote.created_at,
        remote.updated_at,
      ],
    );
    deckId = result.lastInsertId as number;
  }

  await db.execute('DELETE FROM deck_words WHERE deck_id = ?', [deckId]);
  const remoteWordIds = Array.isArray(remote.word_ids)
    ? [...new Set(remote.word_ids.filter((id): id is string => typeof id === 'string'))]
    : [];
  for (const wordSyncId of remoteWordIds) {
    const words = await db.select<Array<{ id: number }>>(
      `SELECT id FROM words
       WHERE sync_id = ? AND learning_language = ? AND translation_language = ?`,
      [wordSyncId, remote.learning_language, remote.translation_language],
    );
    if (!words[0]) continue;
    await db.execute(
      'INSERT OR IGNORE INTO deck_words (deck_id, word_id, added_at) VALUES (?, ?, ?)',
      [deckId, words[0].id, remote.updated_at],
    );
  }
  return deckId;
}

async function deleteLocalDeck(db: Database, deckId: number): Promise<void> {
  await db.execute('DELETE FROM deck_words WHERE deck_id = ?', [deckId]);
  await db.execute('DELETE FROM decks WHERE id = ?', [deckId]);
}

async function syncDecks(
  db: Database,
  userId: string,
  remoteDecks: RemoteDeck[],
): Promise<CloudSyncSummary> {
  const summary: CloudSyncSummary = { uploaded: 0, downloaded: 0, deleted: 0 };
  const localDecks = await readLocalDecks(db);
  const tombstones = await db.select<LocalTombstone[]>(
    "SELECT * FROM sync_tombstones WHERE entity_type = 'deck'",
  );
  const localById = new Map(localDecks.map((deck) => [deck.sync_id, deck]));
  const localByNatural = new Map(localDecks.map((deck) => [
    naturalKey(deck.learning_language, deck.translation_language, deck.name),
    deck,
  ]));

  const readdedTombstones = new Set<string>();
  for (const tombstone of tombstones) {
    const key = naturalKey(
      tombstone.learning_language,
      tombstone.translation_language,
      tombstone.normalized_word,
    );
    const readdedDeck = localByNatural.get(key);
    if (readdedDeck && dateValue(readdedDeck.updated_at) >= dateValue(tombstone.deleted_at)) {
      localById.delete(readdedDeck.sync_id);
      readdedDeck.sync_id = tombstone.sync_id;
      localById.set(readdedDeck.sync_id, readdedDeck);
      await db.execute('UPDATE decks SET sync_id = ? WHERE id = ?', [tombstone.sync_id, readdedDeck.id]);
      readdedTombstones.add(tombstone.sync_id);
    }
  }

  const pendingTombstones = tombstones.filter((item) => !readdedTombstones.has(item.sync_id));
  const tombById = new Map(pendingTombstones.map((item) => [item.sync_id, item]));
  const tombByNatural = new Map(pendingTombstones.map((item) => [
    naturalKey(item.learning_language, item.translation_language, item.normalized_word),
    item,
  ]));
  const processedLocal = new Set<number>();
  const processedTombstones = new Set<string>();
  const removeTombstones = new Set<string>(readdedTombstones);
  const uploads: JsonRecord[] = [];

  for (const remote of remoteDecks) {
    const key = naturalKey(remote.learning_language, remote.translation_language, remote.name);
    const tombstone = tombById.get(remote.id) ?? tombByNatural.get(key);
    if (tombstone) {
      processedTombstones.add(tombstone.sync_id);
      if (!remote.deleted_at && dateValue(remote.updated_at) > dateValue(tombstone.deleted_at)) {
        await applyRemoteDeck(db, remote);
        removeTombstones.add(tombstone.sync_id);
        summary.downloaded += 1;
      } else if (remote.deleted_at && dateValue(remote.updated_at) >= dateValue(tombstone.deleted_at)) {
        removeTombstones.add(tombstone.sync_id);
      } else {
        uploads.push({
          ...remote,
          user_id: userId,
          updated_at: tombstone.deleted_at,
          deleted_at: tombstone.deleted_at,
        });
        removeTombstones.add(tombstone.sync_id);
        summary.uploaded += 1;
      }
      continue;
    }

    const local = localById.get(remote.id) ?? localByNatural.get(key);
    if (!local) {
      if (!remote.deleted_at) {
        await applyRemoteDeck(db, remote);
        summary.downloaded += 1;
      }
      continue;
    }

    processedLocal.add(local.id);
    if (local.sync_id !== remote.id) {
      await db.execute('UPDATE decks SET sync_id = ? WHERE id = ?', [remote.id, local.id]);
      local.sync_id = remote.id;
    }

    if (remote.deleted_at) {
      if (dateValue(remote.updated_at) >= dateValue(local.updated_at)) {
        await deleteLocalDeck(db, local.id);
        summary.deleted += 1;
      } else {
        uploads.push(localDeckToRemote(local, userId));
        summary.uploaded += 1;
      }
    } else if (dateValue(remote.updated_at) > dateValue(local.updated_at)) {
      await applyRemoteDeck(db, remote, local.id);
      summary.downloaded += 1;
    } else if (dateValue(local.updated_at) > dateValue(remote.updated_at)) {
      uploads.push(localDeckToRemote(local, userId));
      summary.uploaded += 1;
    }
  }

  for (const local of localDecks) {
    if (processedLocal.has(local.id)) continue;
    uploads.push(localDeckToRemote(local, userId));
    summary.uploaded += 1;
  }

  for (const tombstone of pendingTombstones) {
    if (processedTombstones.has(tombstone.sync_id)) continue;
    uploads.push({
      id: tombstone.sync_id,
      user_id: userId,
      learning_language: tombstone.learning_language,
      translation_language: tombstone.translation_language,
      name: tombstone.normalized_word,
      word_ids: [],
      created_at: tombstone.deleted_at,
      updated_at: tombstone.deleted_at,
      deleted_at: tombstone.deleted_at,
    });
    removeTombstones.add(tombstone.sync_id);
    summary.uploaded += 1;
  }

  await upsertRows('decks', uploads);
  for (const syncId of removeTombstones) {
    await db.execute('DELETE FROM sync_tombstones WHERE sync_id = ?', [syncId]);
  }
  return summary;
}

async function syncQuizResults(
  db: Database,
  userId: string,
  remoteEvents: RemoteQuizEvent[],
): Promise<CloudSyncSummary> {
  const summary: CloudSyncSummary = { uploaded: 0, downloaded: 0, deleted: 0 };
  const local = await db.select<LocalQuizRow[]>(
    `SELECT qr.*, w.sync_id AS word_sync_id
     FROM quiz_results qr
     LEFT JOIN words w ON w.id = qr.word_id`,
  );
  const localById = new Map(local.map((item) => [item.sync_id, item]));
  const remoteIds = new Set(remoteEvents.map((item) => item.id));

  for (const remote of remoteEvents) {
    if (localById.has(remote.id)) continue;
    const words = await db.select<Array<{ id: number }>>(
      'SELECT id FROM words WHERE sync_id = ?',
      [remote.word_id],
    );
    if (!words[0]) continue;
    await db.execute(
      `INSERT INTO quiz_results
       (session_id, word_id, question_type, correct, answered_at, sync_id, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        remote.session_id,
        words[0].id,
        remote.question_type,
        remote.correct,
        remote.answered_at,
        remote.id,
        remote.updated_at,
      ],
    );
    summary.downloaded += 1;
  }

  const uploads: JsonRecord[] = [];
  for (const item of local) {
    if (remoteIds.has(item.sync_id) || !item.word_sync_id) continue;
    uploads.push({
      id: item.sync_id,
      user_id: userId,
      word_id: item.word_sync_id,
      session_id: item.session_id,
      question_type: item.question_type,
      correct: Boolean(item.correct),
      answered_at: item.answered_at,
      updated_at: item.updated_at,
    });
    summary.uploaded += 1;
  }
  await upsertRows('quiz_events', uploads);
  return summary;
}

async function readLocalPreferences(db: Database): Promise<{
  payload: Record<string, string>;
  updatedAt: string;
}> {
  const rows = await db.select<Array<{ key: string; value: string; updated_at: string }>>(
    'SELECT key, value, updated_at FROM settings',
  );
  const payload: Record<string, string> = {};
  let latest = 0;
  let latestText = new Date(0).toISOString();
  for (const row of rows) {
    if (!SYNCED_PREFERENCE_KEYS.has(row.key)) continue;
    payload[row.key] = row.value;
    if (dateValue(row.updated_at) > latest) {
      latest = dateValue(row.updated_at);
      latestText = row.updated_at;
    }
  }
  return { payload, updatedAt: latestText };
}

async function applyRemotePreferences(db: Database, remote: RemotePreferences): Promise<void> {
  for (const [key, value] of Object.entries(remote.payload ?? {})) {
    if (!SYNCED_PREFERENCE_KEYS.has(key) || typeof value !== 'string') continue;
    let storedValue = value;
    let updatedAt = remote.updated_at;
    if (key === ACHIEVEMENT_UNLOCKS_SETTING) {
      const localValue = await getInternalSetting(db, key);
      storedValue = mergeAchievementUnlocks(localValue, value);
      if (storedValue !== serializeAchievementUnlocks(parseAchievementUnlocks(value))) {
        updatedAt = new Date().toISOString();
      }
    }
    await db.execute(
      'INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, ?)',
      [key, storedValue, updatedAt],
    );
  }
}

async function syncPreferences(
  db: Database,
  userId: string,
  localWasEmpty: boolean,
): Promise<CloudSyncSummary> {
  const summary: CloudSyncSummary = { uploaded: 0, downloaded: 0, deleted: 0 };
  const { data, error } = await supabase
    .from('user_preferences')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw syncError('Could not read preferences', error);

  const remote = data as unknown as RemotePreferences | null;
  let local = await readLocalPreferences(db);
  const syncedBefore = await getInternalSetting(db, CLOUD_PREFERENCES_SYNCED_KEY);
  const shouldDownload = Boolean(remote) && (
    (!syncedBefore && localWasEmpty)
    || (Boolean(syncedBefore) && dateValue(remote?.updated_at) > dateValue(local.updatedAt))
  );

  let remoteNeedsAchievementUpload = false;
  if (remote) {
    const localUnlocks = serializeAchievementUnlocks(
      parseAchievementUnlocks(local.payload[ACHIEVEMENT_UNLOCKS_SETTING]),
    );
    const remoteUnlocks = serializeAchievementUnlocks(
      parseAchievementUnlocks(remote.payload?.[ACHIEVEMENT_UNLOCKS_SETTING]),
    );
    const mergedUnlocks = mergeAchievementUnlocks(localUnlocks, remoteUnlocks);
    remoteNeedsAchievementUpload = mergedUnlocks !== remoteUnlocks;
    if (mergedUnlocks !== localUnlocks) {
      await setInternalSetting(db, ACHIEVEMENT_UNLOCKS_SETTING, mergedUnlocks);
      local = await readLocalPreferences(db);
    }
  }

  if (remote && shouldDownload) {
    await applyRemotePreferences(db, remote);
    summary.downloaded += 1;
    local = await readLocalPreferences(db);
  }

  const shouldUpload = !remote
    || remoteNeedsAchievementUpload
    || (!shouldDownload && (
      !syncedBefore || dateValue(local.updatedAt) > dateValue(remote.updated_at)
    ));
  if (shouldUpload) {
    const { error: upsertError } = await supabase.from('user_preferences').upsert({
      user_id: userId,
      payload: local.payload,
      updated_at: local.updatedAt,
    }, { onConflict: 'user_id' });
    if (upsertError) throw syncError('Could not update preferences', upsertError);
    summary.uploaded += 1;
  }

  await setInternalSetting(db, CLOUD_PREFERENCES_SYNCED_KEY, 'true');
  return summary;
}

function combineSummaries(...items: CloudSyncSummary[]): CloudSyncSummary {
  return items.reduce((total, item) => ({
    uploaded: total.uploaded + item.uploaded,
    downloaded: total.downloaded + item.downloaded,
    deleted: total.deleted + item.deleted,
  }), { uploaded: 0, downloaded: 0, deleted: 0 });
}

export async function synchronizeCloud(userId: string): Promise<CloudSyncSummary> {
  const db = await getDb();
  const boundUserId = await getInternalSetting(db, CLOUD_BOUND_USER_KEY);
  if (boundUserId && boundUserId !== userId) {
    throw new Error(
      'This local library is already connected to another VocabMaster account. '
      + 'Sign in with the original account to prevent private vocabulary from being uploaded to the wrong user.',
    );
  }

  await ensureLocalSyncIds(db);
  const [{ count: localWordCount }] = await db.select<Array<{ count: number }>>(
    'SELECT COUNT(*) AS count FROM words',
  );
  const localWasEmpty = Number(localWordCount) === 0;

  // Reading first verifies that the migration and RLS are installed before binding this library.
  const [remoteVocabulary, remoteQuiz, remoteDecks] = await Promise.all([
    fetchAll<RemoteVocabItem>('vocab_items', userId),
    fetchAll<RemoteQuizEvent>('quiz_events', userId),
    fetchAll<RemoteDeck>('decks', userId),
  ]);
  if (!boundUserId) await setInternalSetting(db, CLOUD_BOUND_USER_KEY, userId);

  const vocabulary = await syncVocabulary(db, userId, remoteVocabulary);
  const decks = await syncDecks(db, userId, remoteDecks);
  const quiz = await syncQuizResults(db, userId, remoteQuiz);
  const newlyLearned = await refreshAllWordMastery(db);
  const masteryUpdates = newlyLearned > 0
    ? await syncVocabulary(db, userId, remoteVocabulary)
    : { uploaded: 0, downloaded: 0, deleted: 0 };
  const preferences = await syncPreferences(db, userId, localWasEmpty);
  return combineSummaries(vocabulary, masteryUpdates, decks, quiz, preferences);
}
