import type {
  AnswerMeaning,
  ListeningReviewItem,
  MultipleChoiceReviewItem,
} from '../../lib/exerciseReview';
import { InteractiveSentence } from '../Learning/InteractiveSentence';

interface QuizResultsPanelProps {
  answers: { correct: boolean }[];
  onDone: () => void;
  title?: string;
  doneLabel?: string;
  reviewItems?: MultipleChoiceReviewItem[];
  listeningReviewItems?: ListeningReviewItem[];
}

function ReviewStatus({ correct, questionNumber }: { correct: boolean; questionNumber: number }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <p className="text-xs font-semibold uppercase tracking-wider text-text-dim">
        Question {questionNumber}
      </p>
      <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
        correct
          ? 'bg-success/20 text-success'
          : 'bg-danger/20 text-danger'
      }`}>
        {correct ? '✓ Correct' : '✕ Incorrect'}
      </span>
    </div>
  );
}

function reviewCardClass(correct: boolean): string {
  return correct
    ? 'border-success/50 bg-success/5'
    : 'border-danger/50 bg-danger/5';
}

function AnswerMeaningCard({
  answer,
  label,
  tone,
}: {
  answer: AnswerMeaning;
  label: string;
  tone: 'correct' | 'incorrect';
}) {
  const hasMeaning = Boolean(answer.translation?.trim() || answer.definition?.trim());

  return (
    <div className={`rounded-lg border p-4 ${
      tone === 'correct'
        ? 'border-success/40 bg-success/10'
        : 'border-danger/40 bg-danger/10'
    }`}>
      <p className={`text-[11px] font-semibold uppercase tracking-wider ${
        tone === 'correct' ? 'text-success' : 'text-danger'
      }`}>
        {label}
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <p className="text-lg font-semibold text-text">{answer.word}</p>
        {answer.partOfSpeech && (
          <span className="rounded bg-primary/15 px-2 py-0.5 text-[11px] text-primary-light">
            {answer.partOfSpeech}
          </span>
        )}
      </div>
      {answer.translation?.trim() && (
        <p className="mt-2 font-medium text-text">{answer.translation}</p>
      )}
      {answer.definition?.trim() && (
        <p className="mt-1 text-sm leading-relaxed text-text-muted">{answer.definition}</p>
      )}
      {!hasMeaning && (
        <p className="mt-2 text-sm italic text-text-dim">Meaning unavailable.</p>
      )}
    </div>
  );
}

export function QuizResultsPanel({
  answers,
  onDone,
  title = 'Session Complete!',
  doneLabel = 'Back to Home',
  reviewItems,
  listeningReviewItems,
}: QuizResultsPanelProps) {
  const correct = answers.filter((answer) => answer.correct).length;
  const total = answers.length;
  const percentage = total > 0 ? Math.round((correct / total) * 100) : 0;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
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

      {reviewItems && reviewItems.length > 0 && (
        <section aria-labelledby="answer-review-heading" className="space-y-4">
          <div>
            <h3 id="answer-review-heading" className="text-2xl font-bold">Review questions</h3>
            <p className="mt-1 text-sm text-text-dim">
              Green questions were correct. Red questions show what you chose and the correct answer.
            </p>
          </div>

          {reviewItems.map((item) => (
            <article
              key={item.questionNumber}
              className={`rounded-xl border p-6 ${reviewCardClass(item.correct)}`}
            >
              <ReviewStatus correct={item.correct} questionNumber={item.questionNumber} />

              <p className="mt-4 text-lg leading-relaxed text-text">
                <InteractiveSentence sentence={item.sentence} />
              </p>

              <div className={`mt-5 grid gap-3 ${item.correct ? '' : 'md:grid-cols-2'}`}>
                <AnswerMeaningCard
                  answer={item.selected}
                  label={item.correct ? 'Your answer' : 'Your choice'}
                  tone={item.correct ? 'correct' : 'incorrect'}
                />
                {!item.correct && (
                  <AnswerMeaningCard
                    answer={item.correctAnswer}
                    label="Correct answer"
                    tone="correct"
                  />
                )}
              </div>
            </article>
          ))}
        </section>
      )}

      {listeningReviewItems && listeningReviewItems.length > 0 && (
        <section aria-labelledby="listening-review-heading" className="space-y-4">
          <div>
            <h3 id="listening-review-heading" className="text-2xl font-bold">Review answers</h3>
            <p className="mt-1 text-sm text-text-dim">
              Solved words are green. Revealed or incorrect answers are red.
            </p>
          </div>

          {listeningReviewItems.map((item) => (
            <article
              key={item.questionNumber}
              className={`rounded-xl border p-6 ${reviewCardClass(item.correct)}`}
            >
              <ReviewStatus correct={item.correct} questionNumber={item.questionNumber} />

              <div className={`mt-5 grid gap-3 ${item.correct ? '' : 'md:grid-cols-2'}`}>
                <div className={`rounded-lg border p-4 ${
                  item.correct
                    ? 'border-success/40 bg-success/10'
                    : 'border-danger/40 bg-danger/10'
                }`}>
                  <p className={`text-[11px] font-semibold uppercase tracking-wider ${
                    item.correct ? 'text-success' : 'text-danger'
                  }`}>
                    Your answer
                  </p>
                  <p className="mt-1 text-lg font-semibold text-text">{item.selectedAnswer}</p>
                  {item.correct && item.correctAnswer.translation?.trim() && (
                    <p className="mt-2 font-medium text-text">{item.correctAnswer.translation}</p>
                  )}
                  {item.correct && item.correctAnswer.definition?.trim() && (
                    <p className="mt-1 text-sm leading-relaxed text-text-muted">
                      {item.correctAnswer.definition}
                    </p>
                  )}
                </div>

                {!item.correct && (
                  <AnswerMeaningCard
                    answer={item.correctAnswer}
                    label="Correct answer"
                    tone="correct"
                  />
                )}
              </div>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
