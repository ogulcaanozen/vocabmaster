export const DISCOVERY_LEVELS = ['B2', 'C1', 'C2'] as const;

export type DiscoveryLevel = (typeof DISCOVERY_LEVELS)[number];

export const DEFAULT_DISCOVERY_LEVELS: readonly DiscoveryLevel[] = ['C1', 'C2'];

export function normalizeDiscoveryLevels(value: unknown): DiscoveryLevel[] {
  if (!Array.isArray(value)) return [...DEFAULT_DISCOVERY_LEVELS];
  const requested = new Set(value.filter(
    (item): item is DiscoveryLevel => (
      typeof item === 'string'
      && DISCOVERY_LEVELS.includes(item as DiscoveryLevel)
    ),
  ));
  const normalized = DISCOVERY_LEVELS.filter((level) => requested.has(level));
  return normalized.length > 0 ? normalized : [...DEFAULT_DISCOVERY_LEVELS];
}

export function parseDiscoveryLevelsSetting(value: string | null): DiscoveryLevel[] {
  if (!value) return [...DEFAULT_DISCOVERY_LEVELS];
  try {
    return normalizeDiscoveryLevels(JSON.parse(value));
  } catch {
    return [...DEFAULT_DISCOVERY_LEVELS];
  }
}
