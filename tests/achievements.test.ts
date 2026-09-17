import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ACHIEVEMENTS,
  achievementProgressPercent,
  achievementUnlockedAtCount,
  mergeAchievementUnlocks,
  nextAchievement,
  parseAchievementUnlocks,
} from '../src/lib/achievements.ts';

test('achievement milestones match the approved learned-word targets', () => {
  assert.deepEqual(
    ACHIEVEMENTS.map((achievement) => achievement.milestone),
    [100, 250, 500, 1_000, 1_500, 2_000, 3_000, 4_000, 5_000, 6_000, 7_000, 8_000, 9_000, 10_000],
  );
});

test('every achievement has a distinct name', () => {
  const names = ACHIEVEMENTS.map((achievement) => achievement.name);
  assert.equal(new Set(names).size, names.length);
});

test('achievements unlock only at exact milestone crossings', () => {
  assert.equal(achievementUnlockedAtCount(99), null);
  assert.equal(achievementUnlockedAtCount(100)?.name, 'Spark of Speech');
  assert.equal(achievementUnlockedAtCount(101), null);
  assert.equal(achievementUnlockedAtCount(10_000)?.name, 'The Living Lexicon');
});

test('next achievement and segment progress advance through milestones', () => {
  assert.equal(nextAchievement(100)?.milestone, 250);
  assert.equal(achievementProgressPercent(175, ACHIEVEMENTS[1]), 50);
  assert.equal(nextAchievement(10_000), null);
});

test('achievement unlock records merge permanently across devices', () => {
  const local = JSON.stringify({
    100: '2026-01-03T10:00:00.000Z',
    250: '2026-02-01T10:00:00.000Z',
  });
  const remote = JSON.stringify({
    100: '2026-01-02T10:00:00.000Z',
    500: '2026-03-01T10:00:00.000Z',
  });
  assert.deepEqual(parseAchievementUnlocks(mergeAchievementUnlocks(local, remote)), {
    100: '2026-01-02T10:00:00.000Z',
    250: '2026-02-01T10:00:00.000Z',
    500: '2026-03-01T10:00:00.000Z',
  });
});
