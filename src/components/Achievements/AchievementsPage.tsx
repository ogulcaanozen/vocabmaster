import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ACHIEVEMENTS,
  achievementProgressPercent,
  type AchievementUnlocks,
} from '../../lib/achievements';
import {
  getAchievementSnapshot,
  LOCAL_DATA_CHANGED_EVENT,
  type LearnedWordTimelineEntry,
} from '../../lib/database';

function formatUnlockDate(value: string): string {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? value
    : parsed.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
}

export function AchievementsPage() {
  const [timeline, setTimeline] = useState<LearnedWordTimelineEntry[]>([]);
  const [unlocks, setUnlocks] = useState<AchievementUnlocks>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAchievements = useCallback(async () => {
    try {
      const snapshot = await getAchievementSnapshot();
      setTimeline(snapshot.timeline);
      setUnlocks(snapshot.unlocks);
      setError(null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : String(loadError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAchievements();
    const refresh = () => void loadAchievements();
    window.addEventListener(LOCAL_DATA_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(LOCAL_DATA_CHANGED_EVENT, refresh);
  }, [loadAchievements]);

  const learnedWords = timeline.length;
  const unlockedCount = ACHIEVEMENTS.filter(
    (achievement) => Boolean(unlocks[String(achievement.milestone)]),
  ).length;
  const next = ACHIEVEMENTS.find(
    (achievement) => !unlocks[String(achievement.milestone)],
  ) ?? null;
  const progress = next ? achievementProgressPercent(learnedWords, next) : 100;
  const cards = useMemo(() => ACHIEVEMENTS.map((achievement) => ({
    ...achievement,
    unlocked: Boolean(unlocks[String(achievement.milestone)]),
    unlockedAt: unlocks[String(achievement.milestone)] ?? null,
  })), [unlocks]);

  if (loading) {
    return <div className="p-8 text-text-dim">Loading achievements…</div>;
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8 p-8">
      <header>
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-amber-300 to-yellow-600 text-2xl text-slate-950 shadow-lg shadow-amber-500/20">
            ♛
          </div>
          <div>
            <h2 className="text-2xl font-bold">Achievements</h2>
            <p className="text-sm text-text-dim">
              Master words, complete your collection, and earn every vocabulary badge.
            </p>
          </div>
        </div>
      </header>

      {error && (
        <div role="alert" className="rounded-xl border border-danger/40 bg-danger/10 p-4 text-sm text-danger">
          Could not load achievements: {error}
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-primary/30 bg-surface shadow-xl shadow-primary/5">
        <div className="grid gap-6 p-6 md:grid-cols-[1fr_auto] md:items-center">
          <div>
            <div className="mb-2 flex flex-wrap items-end gap-x-3 gap-y-1">
              <span className="text-4xl font-bold text-primary-light">
                {learnedWords.toLocaleString()}
              </span>
              <span className="pb-1 text-sm text-text-muted">words learned across all languages</span>
            </div>
            {next ? (
              <p className="text-sm text-text-muted">
                {(next.milestone - learnedWords).toLocaleString()} more to unlock{' '}
                <span className="font-semibold text-text">{next.name}</span>
              </p>
            ) : (
              <p className="text-sm font-medium text-success">
                Every vocabulary achievement is unlocked.
              </p>
            )}
            <div className="mt-4 h-3 overflow-hidden rounded-full bg-surface-light">
              <div
                className="h-full rounded-full bg-gradient-to-r from-primary to-success transition-all duration-500"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
          <div className="min-w-32 rounded-xl border border-surface-lighter bg-bg/40 px-5 py-4 text-center">
            <div className="text-3xl font-bold text-success">{unlockedCount}/{ACHIEVEMENTS.length}</div>
            <div className="mt-1 text-xs uppercase tracking-wider text-text-dim">Unlocked</div>
          </div>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        {cards.map((achievement) => (
          <article
            key={achievement.milestone}
            className={`relative overflow-hidden rounded-xl border p-5 transition-colors ${
              achievement.unlocked
                ? 'border-success/35 bg-surface hover:border-success/60'
                : 'border-surface-lighter bg-surface/60'
            }`}
          >
            {achievement.unlocked && (
              <div className="absolute right-0 top-0 rounded-bl-xl bg-success/15 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-success">
                Unlocked
              </div>
            )}
            <div className="flex gap-4">
              <div
                className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-2 text-3xl shadow-lg ${
                  achievement.unlocked
                    ? `border-white/25 bg-gradient-to-br ${achievement.accent} text-white shadow-black/20`
                    : 'border-surface-lighter bg-bg/50 text-text-dim grayscale'
                }`}
                aria-hidden="true"
              >
                {achievement.unlocked ? achievement.icon : '🔒'}
              </div>
              <div className="min-w-0 flex-1 pr-2">
                <p className="text-xs font-bold uppercase tracking-wider text-primary-light">
                  {achievement.milestone.toLocaleString()} words
                </p>
                <h3 className={`mt-1 text-lg font-bold ${
                  achievement.unlocked ? 'text-text' : 'text-text-muted'
                }`}>
                  {achievement.name}
                </h3>
                <p className="mt-1 text-sm text-text-dim">{achievement.description}</p>
                <p className={`mt-3 text-xs ${
                  achievement.unlocked ? 'text-success' : 'text-text-dim'
                }`}>
                  {achievement.unlockedAt
                    ? `Unlocked ${formatUnlockDate(achievement.unlockedAt)}`
                    : `${Math.max(0, achievement.milestone - learnedWords).toLocaleString()} words remaining`}
                </p>
              </div>
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
