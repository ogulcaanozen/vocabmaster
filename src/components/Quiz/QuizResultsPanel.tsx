interface QuizResultsPanelProps {
  answers: { correct: boolean }[];
  onDone: () => void;
  title?: string;
  doneLabel?: string;
}

export function QuizResultsPanel({
  answers,
  onDone,
  title = 'Session Complete!',
  doneLabel = 'Back to Home',
}: QuizResultsPanelProps) {
  const correct = answers.filter((answer) => answer.correct).length;
  const total = answers.length;
  const percentage = total > 0 ? Math.round((correct / total) * 100) : 0;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="bg-surface rounded-xl border border-surface-lighter p-12 text-center space-y-6">
        <div className="text-6xl">{percentage >= 80 ? '🎉' : percentage >= 50 ? '👍' : '💪'}</div>
        <div>
          <h2 className="text-3xl font-bold mb-2">{title}</h2>
          <p className="text-text-muted">
            {percentage >= 80
              ? 'Excellent work!'
              : percentage >= 50
                ? 'Good job, keep practicing!'
                : "Don't worry, practice makes perfect!"}
          </p>
        </div>

        {total > 0 && (
          <div className="space-y-4">
            <div className="text-5xl font-bold text-primary-light">{percentage}%</div>
            <p className="text-text-muted">{correct} out of {total} correct</p>
            <div className="h-4 bg-surface-light rounded-full overflow-hidden max-w-xs mx-auto">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  percentage >= 80 ? 'bg-success' : percentage >= 50 ? 'bg-warning' : 'bg-danger'
                }`}
                style={{ width: `${percentage}%` }}
              />
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onDone}
          className="bg-primary hover:bg-primary-dark text-white px-8 py-3 rounded-lg font-medium transition-colors cursor-pointer"
        >
          {doneLabel}
        </button>
      </div>
    </div>
  );
}
