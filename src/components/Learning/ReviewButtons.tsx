import { useSessionStore } from '../../stores/sessionStore';
import type { ReviewRating } from '../../lib/srsAlgorithm';

const buttons: { rating: ReviewRating; label: string; time: string; color: string }[] = [
  { rating: 'again', label: 'Again', time: '1 min', color: 'bg-danger hover:bg-red-600' },
  { rating: 'hard', label: 'Hard', time: '10 min', color: 'bg-warning hover:bg-amber-600' },
  { rating: 'good', label: 'Good', time: '1 day', color: 'bg-primary hover:bg-primary-dark' },
  { rating: 'easy', label: 'Easy', time: '5 days', color: 'bg-success hover:bg-green-600' },
];

export function ReviewButtons() {
  const { rateCard } = useSessionStore();

  return (
    <div className="flex gap-3 pt-4">
      {buttons.map((btn) => (
        <button
          key={btn.rating}
          onClick={() => rateCard(btn.rating)}
          className={`flex-1 ${btn.color} text-white rounded-lg py-3 font-medium transition-colors cursor-pointer`}
        >
          <div className="text-sm">{btn.label}</div>
          <div className="text-xs opacity-75">{btn.time}</div>
        </button>
      ))}
    </div>
  );
}
