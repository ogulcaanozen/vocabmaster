export interface DiscoveryHistoryEntry {
  shownCount: number;
  lastShownAt: string | null;
}
export type DiscoveryHistory = Record<string, DiscoveryHistoryEntry>;

const RECENT_WORD_LIMIT = 10;
const WEIGHT_EXPONENT = 1.25;

function timestamp(value: string | null): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function discoverySelectionWeight(
  entry: DiscoveryHistoryEntry | undefined,
  recentPosition: number | undefined,
): number {
  const shownCount = Math.max(0, Math.floor(entry?.shownCount ?? 0));
  const frequencyWeight = 1 / Math.pow(shownCount + 1, WEIGHT_EXPONENT);
  const recencyWeight = recentPosition === 0
    ? 0.05
    : recentPosition !== undefined && recentPosition < RECENT_WORD_LIMIT
      ? 0.25
      : 1;
  return frequencyWeight * recencyWeight;
}

export function selectDiscoveryWord(
  candidates: readonly string[],
  history: DiscoveryHistory,
  excludedWords: ReadonlySet<string> = new Set<string>(),
  random: () => number = Math.random,
): string | null {
  const available = candidates.filter((word) => !excludedWords.has(word));
  if (available.length === 0) return null;

  const recentPositions = new Map(
    Object.entries(history)
      .filter(([, entry]) => timestamp(entry.lastShownAt) > 0)
      .sort(([, first], [, second]) => timestamp(second.lastShownAt) - timestamp(first.lastShownAt))
      .slice(0, RECENT_WORD_LIMIT)
      .map(([word], index) => [word, index]),
  );
  const weighted = available.map((word) => ({
    word,
    weight: discoverySelectionWeight(history[word], recentPositions.get(word)),
  }));
  const totalWeight = weighted.reduce((total, item) => total + item.weight, 0);
  const randomValue = Math.min(Math.max(random(), 0), 1 - Number.EPSILON);
  let threshold = randomValue * totalWeight;

  for (const item of weighted) {
    threshold -= item.weight;
    if (threshold < 0) return item.word;
  }
  return weighted[weighted.length - 1]?.word ?? null;
}
