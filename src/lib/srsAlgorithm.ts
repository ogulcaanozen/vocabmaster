export type ReviewRating = 'again' | 'hard' | 'good' | 'easy';

export interface SrsUpdate {
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  nextReview: string;
  status: string;
}

export type SrsOptions = Record<ReviewRating, SrsUpdate>;

const MIN_EASE = 1.3;
const STARTING_EASE = 2.5;
const HARD_MULTIPLIER = 1.1;
const GOOD_INTERVAL_SCALE = 0.8;
const EASY_BONUS = 1.2;
const INITIAL_EASY_INTERVAL_DAYS = 4;
const AGAIN_INTERVAL_DAYS = 1 / 1440;
const LEARNING_HARD_INTERVAL_DAYS = 10 / 1440;

function safeEase(value: number): number {
  return Number.isFinite(value) ? Math.max(value, MIN_EASE) : STARTING_EASE;
}

function reviewInterval(value: number): number {
  return Math.max(1, Math.round(Number.isFinite(value) ? value : 1));
}

function atInterval(now: Date, intervalDays: number): string {
  return new Date(now.getTime() + intervalDays * 86_400_000).toISOString();
}

function matureReviewIntervals(previousInterval: number, ease: number): {
  hard: number;
  good: number;
  easy: number;
} {
  const hard = Math.max(
    previousInterval + 1,
    Math.round(previousInterval * HARD_MULTIPLIER),
  );
  const good = Math.max(
    hard + 1,
    Math.round(previousInterval * ease * GOOD_INTERVAL_SCALE),
  );
  const easy = Math.max(
    INITIAL_EASY_INTERVAL_DAYS,
    good + 1,
    Math.round(previousInterval * ease * GOOD_INTERVAL_SCALE * EASY_BONUS),
  );
  return { hard, good, easy };
}

export function calculateSrs(
  rating: ReviewRating,
  currentEase: number,
  currentInterval: number,
  currentReps: number,
  currentStatus = 'new',
  now = new Date(),
): SrsUpdate {
  const ease = safeEase(currentEase);
  const repetitions = Number.isFinite(currentReps) ? Math.max(0, currentReps) : 0;
  const isLearning = currentStatus !== 'review' || repetitions === 0 || currentInterval < 1;

  if (rating === 'again') {
    return {
      easeFactor: isLearning ? ease : Math.max(ease - 0.2, MIN_EASE),
      intervalDays: AGAIN_INTERVAL_DAYS,
      repetitions: 0,
      nextReview: atInterval(now, AGAIN_INTERVAL_DAYS),
      status: 'learning',
    };
  }

  if (isLearning) {
    if (rating === 'hard') {
      return {
        easeFactor: ease,
        intervalDays: LEARNING_HARD_INTERVAL_DAYS,
        repetitions: 0,
        nextReview: atInterval(now, LEARNING_HARD_INTERVAL_DAYS),
        status: 'learning',
      };
    }

    const intervalDays = rating === 'easy' ? INITIAL_EASY_INTERVAL_DAYS : 1;
    return {
      easeFactor: rating === 'easy' ? ease + 0.15 : ease,
      intervalDays,
      repetitions: 1,
      nextReview: atInterval(now, intervalDays),
      status: 'review',
    };
  }

  const previousInterval = reviewInterval(currentInterval);
  const matureIntervals = matureReviewIntervals(previousInterval, ease);
  if (rating === 'hard') {
    return {
      easeFactor: Math.max(ease - 0.15, MIN_EASE),
      intervalDays: matureIntervals.hard,
      repetitions: repetitions + 1,
      nextReview: atInterval(now, matureIntervals.hard),
      status: 'review',
    };
  }

  if (rating === 'good') {
    return {
      easeFactor: ease,
      intervalDays: matureIntervals.good,
      repetitions: repetitions + 1,
      nextReview: atInterval(now, matureIntervals.good),
      status: 'review',
    };
  }

  return {
    easeFactor: ease + 0.15,
    intervalDays: matureIntervals.easy,
    repetitions: repetitions + 1,
    nextReview: atInterval(now, matureIntervals.easy),
    status: 'review',
  };
}

export function getSrsOptions(
  currentEase: number,
  currentInterval: number,
  currentReps: number,
  currentStatus: string,
  now = new Date(),
): SrsOptions {
  return {
    again: calculateSrs('again', currentEase, currentInterval, currentReps, currentStatus, now),
    hard: calculateSrs('hard', currentEase, currentInterval, currentReps, currentStatus, now),
    good: calculateSrs('good', currentEase, currentInterval, currentReps, currentStatus, now),
    easy: calculateSrs('easy', currentEase, currentInterval, currentReps, currentStatus, now),
  };
}

export function formatInterval(intervalDays: number): string {
  const totalMinutes = Math.max(1, Math.round(intervalDays * 1440));
  if (totalMinutes < 60) return `${totalMinutes} min`;

  const totalHours = Math.round(intervalDays * 24);
  if (intervalDays < 1) return `${totalHours} ${totalHours === 1 ? 'hour' : 'hours'}`;

  const days = Math.max(1, Math.round(intervalDays));
  if (days < 365) return `${days} ${days === 1 ? 'day' : 'days'}`;

  const years = Math.round(days / 365);
  return `${years} ${years === 1 ? 'year' : 'years'}`;
}

export interface ReviewCountdown {
  due: boolean;
  label: string;
  reviewTimestamp: number | null;
}

function reviewTimestamp(value: string | null | undefined): number | null {
  if (!value?.trim()) return null;
  const normalized = value.includes('T') ? value : `${value.replace(' ', 'T')}Z`;
  const timestamp = Date.parse(normalized);
  return Number.isFinite(timestamp) ? timestamp : null;
}

export function getReviewCountdown(
  nextReview: string | null | undefined,
  now = Date.now(),
): ReviewCountdown {
  const timestamp = reviewTimestamp(nextReview);
  if (timestamp === null) {
    return { due: false, label: 'Review time unavailable', reviewTimestamp: null };
  }

  const remainingSeconds = Math.max(0, Math.ceil((timestamp - now) / 1000));
  if (remainingSeconds === 0) {
    return { due: true, label: 'Due now', reviewTimestamp: timestamp };
  }

  const days = Math.floor(remainingSeconds / 86_400);
  const hours = Math.floor((remainingSeconds % 86_400) / 3_600);
  const minutes = Math.floor((remainingSeconds % 3_600) / 60);
  const seconds = remainingSeconds % 60;
  let label: string;

  if (days > 0) {
    label = `${days} ${days === 1 ? 'day' : 'days'}`;
    if (hours > 0) label += ` ${hours} ${hours === 1 ? 'hour' : 'hours'}`;
  } else if (hours > 0) {
    label = `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
    if (minutes > 0) label += ` ${minutes} min`;
  } else if (minutes > 0) {
    label = `${minutes} min ${seconds} sec`;
  } else {
    label = `${seconds} sec`;
  }

  return { due: false, label: `Review in ${label}`, reviewTimestamp: timestamp };
}
