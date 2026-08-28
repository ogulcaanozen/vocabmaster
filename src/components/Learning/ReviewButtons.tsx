import { useSessionStore } from '../../stores/sessionStore';
import { formatInterval, getSrsOptions, type ReviewRating } from '../../lib/srsAlgorithm';

const buttons: { rating: ReviewRating; label: string; color: string }[] = [
  { rating: 'again', label: 'Again', color: 'bg-danger hover:bg-red-600' },
  { rating: 'hard', label: 'Hard', color: 'bg-warning hover:bg-amber-600' },
  { rating: 'good', label: 'Good', color: 'bg-primary hover:bg-primary-dark' },
  { rating: 'easy', label: 'Easy', color: 'bg-success hover:bg-green-600' },
];

export function ReviewButtons() {
  const { cards, currentIndex, rateCard, ratingCard } = useSessionStore();
  const card = cards[currentIndex];
  if (!card) return null;

  const options = getSrsOptions(
    card.ease_factor,
    card.interval_days,
    card.repetitions,
    card.status,
  );

  return (
    <div className="flex gap-3 pt-4">
      {buttons.map((btn) => (
        <button
          key={btn.rating}
          type="button"
          onClick={() => void rateCard(btn.rating)}
          disabled={ratingCard}
          className={`flex-1 ${btn.color} text-white rounded-lg py-3 font-medium transition-colors cursor-pointer disabled:cursor-wait disabled:opacity-60`}
        >
          <div className="text-sm">{btn.label}</div>
          <div className="text-xs opacity-75">{formatInterval(options[btn.rating].intervalDays)}</div>
        </button>
      ))}
    </div>
  );
}
