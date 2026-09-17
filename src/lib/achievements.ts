export interface AchievementDefinition {
  milestone: number;
  name: string;
  description: string;
  icon: string;
  accent: string;
}

export const ACHIEVEMENT_UNLOCKED_EVENT = 'vocabmaster:achievement-unlocked';
export const ACHIEVEMENT_UNLOCKS_SETTING = 'achievement_unlocks_v1';

export const ACHIEVEMENTS: readonly AchievementDefinition[] = [
  { milestone: 100, name: 'Spark of Speech', description: 'Learn your first 100 words.', icon: '✦', accent: 'from-cyan-500 to-blue-600' },
  { milestone: 250, name: 'Lexicon Scout', description: 'Chart 250 learned words.', icon: '◈', accent: 'from-emerald-500 to-teal-600' },
  { milestone: 500, name: "Wordsmith's Apprentice", description: 'Forge a vocabulary of 500 learned words.', icon: '⚒', accent: 'from-amber-500 to-orange-600' },
  { milestone: 1_000, name: 'The Thousandfold', description: 'Reach 1,000 learned words.', icon: 'Ⅿ', accent: 'from-violet-500 to-indigo-600' },
  { milestone: 1_500, name: 'Vocabulary Voyager', description: 'Travel beyond 1,500 learned words.', icon: '✧', accent: 'from-sky-500 to-cyan-600' },
  { milestone: 2_000, name: 'Architect of Expression', description: 'Build a foundation of 2,000 learned words.', icon: '⌂', accent: 'from-rose-500 to-pink-600' },
  { milestone: 3_000, name: 'Lexicon Vanguard', description: 'Lead the way with 3,000 learned words.', icon: '◆', accent: 'from-red-500 to-orange-600' },
  { milestone: 4_000, name: 'Keeper of Context', description: 'Command 4,000 learned words.', icon: '⌘', accent: 'from-lime-500 to-emerald-600' },
  { milestone: 5_000, name: 'Master of Meaning', description: 'Master 5,000 learned words.', icon: '◇', accent: 'from-fuchsia-500 to-violet-600' },
  { milestone: 6_000, name: 'Scholar of Subtlety', description: 'Understand 6,000 learned words.', icon: '✺', accent: 'from-yellow-400 to-amber-600' },
  { milestone: 7_000, name: 'Warden of Words', description: 'Guard a collection of 7,000 learned words.', icon: '♜', accent: 'from-slate-400 to-slate-600' },
  { milestone: 8_000, name: 'Language Luminary', description: 'Illuminate 8,000 learned words.', icon: '☀', accent: 'from-orange-400 to-red-600' },
  { milestone: 9_000, name: 'Sage of Nuance', description: 'Reach 9,000 learned words.', icon: '✵', accent: 'from-purple-400 to-fuchsia-600' },
  { milestone: 10_000, name: 'The Living Lexicon', description: 'Achieve the legendary 10,000 learned words.', icon: '♛', accent: 'from-amber-300 to-yellow-600' },
];

export function achievementUnlockedAtCount(
  learnedWords: number,
): AchievementDefinition | null {
  return ACHIEVEMENTS.find((achievement) => achievement.milestone === learnedWords) ?? null;
}

export function nextAchievement(
  learnedWords: number,
): AchievementDefinition | null {
  return ACHIEVEMENTS.find((achievement) => achievement.milestone > learnedWords) ?? null;
}

export function achievementProgressPercent(
  learnedWords: number,
  achievement: AchievementDefinition,
): number {
  const previousMilestone = [...ACHIEVEMENTS]
    .reverse()
    .find((item) => item.milestone < achievement.milestone)?.milestone ?? 0;
  const completed = Math.max(0, learnedWords - previousMilestone);
  const required = achievement.milestone - previousMilestone;
  return Math.min(100, Math.round((completed / required) * 100));
}

export type AchievementUnlocks = Record<string, string>;

export function parseAchievementUnlocks(value: string | null | undefined): AchievementUnlocks {
  if (!value) return {};
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const validMilestones = new Set(ACHIEVEMENTS.map((item) => String(item.milestone)));
    return Object.fromEntries(Object.entries(parsed).filter(
      ([milestone, unlockedAt]) => validMilestones.has(milestone)
        && typeof unlockedAt === 'string'
        && Number.isFinite(Date.parse(unlockedAt)),
    ));
  } catch {
    return {};
  }
}

export function serializeAchievementUnlocks(unlocks: AchievementUnlocks): string {
  const ordered = Object.fromEntries(ACHIEVEMENTS.flatMap((achievement) => {
    const unlockedAt = unlocks[String(achievement.milestone)];
    return unlockedAt ? [[String(achievement.milestone), unlockedAt]] : [];
  }));
  return JSON.stringify(ordered);
}

export function mergeAchievementUnlocks(
  first: string | null | undefined,
  second: string | null | undefined,
): string {
  const merged = parseAchievementUnlocks(first);
  for (const [milestone, unlockedAt] of Object.entries(parseAchievementUnlocks(second))) {
    const existing = merged[milestone];
    if (!existing || Date.parse(unlockedAt) < Date.parse(existing)) {
      merged[milestone] = unlockedAt;
    }
  }
  return serializeAchievementUnlocks(merged);
}
