import rawEnglishDiscoveryEntries from '../assets/english-discovery-b2-c2.json';
import { getSetting, updateSetting } from './database';
import {
  DEFAULT_DISCOVERY_LEVELS,
  parseDiscoveryLevelsSetting,
  type DiscoveryLevel,
} from './discoveryLevels';
import {
  languagePairKey,
  normalizeVocabularyTerm,
  type LanguagePair,
} from './languages';
import type { DiscoveryHistory, DiscoveryHistoryEntry } from './discoverySelection';

export const DISCOVERY_HISTORY_SETTING = 'discovery_history_v1';
export const DISCOVERY_LEVELS_SETTING = 'discovery_levels_v1';

export interface DiscoveryEntry {
  word: string;
  level: DiscoveryLevel;
  partsOfSpeech: string[];
  translationCandidates: string[];
  source: 'profile' | 'academic' | 'elevated';
}

interface DiscoveryHistoryDocument {
  version: 1;
  pairs: Record<string, DiscoveryHistory>;
}

const EMPTY_HISTORY: DiscoveryHistoryDocument = { version: 1, pairs: {} };

function parseHistoryDocument(value: string | null): DiscoveryHistoryDocument {
  if (!value) return { ...EMPTY_HISTORY, pairs: {} };
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== 'object') return { ...EMPTY_HISTORY, pairs: {} };
    const pairsValue = (parsed as { pairs?: unknown }).pairs;
    if (!pairsValue || typeof pairsValue !== 'object') return { ...EMPTY_HISTORY, pairs: {} };

    const pairs: Record<string, DiscoveryHistory> = {};
    for (const [pairKey, entriesValue] of Object.entries(pairsValue)) {
      if (!entriesValue || typeof entriesValue !== 'object') continue;
      const entries: DiscoveryHistory = {};
      for (const [word, entryValue] of Object.entries(entriesValue)) {
        if (!entryValue || typeof entryValue !== 'object') continue;
        const entry = entryValue as { shownCount?: unknown; lastShownAt?: unknown };
        const shownCount = typeof entry.shownCount === 'number' && Number.isFinite(entry.shownCount)
          ? Math.max(0, Math.floor(entry.shownCount))
          : 0;
        const lastShownAt = typeof entry.lastShownAt === 'string' ? entry.lastShownAt : null;
        entries[word] = { shownCount, lastShownAt };
      }
      pairs[pairKey] = entries;
    }
    return { version: 1, pairs };
  } catch {
    return { ...EMPTY_HISTORY, pairs: {} };
  }
}

export const ENGLISH_DISCOVERY_ENTRIES = rawEnglishDiscoveryEntries as DiscoveryEntry[];
export const ENGLISH_DISCOVERY_WORDS = ENGLISH_DISCOVERY_ENTRIES.map(({ word }) => word);
export const DISCOVERY_LEVEL_COUNTS = Object.freeze({
  B2: ENGLISH_DISCOVERY_ENTRIES.filter(({ level }) => level === 'B2').length,
  C1: ENGLISH_DISCOVERY_ENTRIES.filter(({ level }) => level === 'C1').length,
  C2: ENGLISH_DISCOVERY_ENTRIES.filter(({ level }) => level === 'C2').length,
});

export function discoveryEntriesForPair(
  pair: LanguagePair,
  enabledLevels: readonly DiscoveryLevel[] = DEFAULT_DISCOVERY_LEVELS,
): readonly DiscoveryEntry[] {
  const levelSet = new Set(enabledLevels);
  return pair.learningLanguage === 'English' && pair.translationLanguage === 'Turkish'
    ? ENGLISH_DISCOVERY_ENTRIES.filter(({ level }) => levelSet.has(level))
    : [];
}

export function discoveryWordsForPair(
  pair: LanguagePair,
  enabledLevels?: readonly DiscoveryLevel[],
): readonly string[] {
  return discoveryEntriesForPair(pair, enabledLevels).map(({ word }) => word);
}

export async function getDiscoveryLevels(): Promise<DiscoveryLevel[]> {
  return parseDiscoveryLevelsSetting(await getSetting(DISCOVERY_LEVELS_SETTING));
}

export async function updateDiscoveryLevels(levels: readonly DiscoveryLevel[]): Promise<void> {
  const normalized = parseDiscoveryLevelsSetting(JSON.stringify(levels));
  await updateSetting(DISCOVERY_LEVELS_SETTING, JSON.stringify(normalized));
}

export async function getDiscoveryHistory(pair: LanguagePair): Promise<DiscoveryHistory> {
  const document = parseHistoryDocument(await getSetting(DISCOVERY_HISTORY_SETTING));
  return document.pairs[languagePairKey(pair)] ?? {};
}

export async function recordDiscoveryShown(
  word: string,
  pair: LanguagePair,
): Promise<DiscoveryHistoryEntry> {
  const document = parseHistoryDocument(await getSetting(DISCOVERY_HISTORY_SETTING));
  const pairKey = languagePairKey(pair);
  const pairHistory = document.pairs[pairKey] ?? {};
  const normalizedWord = normalizeVocabularyTerm(word, pair.learningLanguage);
  const previous = pairHistory[normalizedWord];
  const next: DiscoveryHistoryEntry = {
    shownCount: Math.max(0, previous?.shownCount ?? 0) + 1,
    lastShownAt: new Date().toISOString(),
  };
  document.pairs[pairKey] = { ...pairHistory, [normalizedWord]: next };
  await updateSetting(DISCOVERY_HISTORY_SETTING, JSON.stringify(document));
  return next;
}
