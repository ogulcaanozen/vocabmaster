import { useEffect, useMemo, useState } from 'react';
import type { QuizQuestion } from '../../lib/quizGeneration';
import type { SpellingQuestion } from '../../lib/spellingExercise';
import { buildListeningReview, buildMultipleChoiceReview } from '../../lib/exerciseReview';
import type { ListeningQuestion } from '../../lib/listeningExercise';
import { useExerciseStore } from '../../stores/exerciseStore';
import { QuizQuestionCard } from '../Quiz/QuizQuestionCard';
import { QuizResultsPanel } from '../Quiz/QuizResultsPanel';
import { ExerciseTypeChooser } from './ExerciseTypeChooser';
import { UnscrambleQuestionCard } from './UnscrambleQuestionCard';
import { ListeningQuestionCard } from './ListeningQuestionCard';

const PAGE_SIZE = 25;

function formatAddedDate(value: string): string {
  const date = new Date(value.includes('T') ? value : `${value.replace(' ', 'T')}Z`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
    .format(date);
}

export function ExercisePage() {
  const {
    phase,
    exerciseType,
    words,
    decks,
    loadingWords,
    error,
    selectedWordIds,
    selectionSource,
    selectedDeckId,
    preparationCompleted,
    preparationTotal,
    questions,
    currentIndex,
    answers,
    selectedAnswer,
    answerCorrect,
    finishedEarly,
    loadWords,
    toggleWord,
    setSelectionSource,
    selectDeck,
    clearSelection,
    continueToExerciseType,
    startExercise,
    answerQuestion,
    nextQuestion,
    finishExercise,
    returnToSelection,
  } = useExerciseStore();
  const [page, setPage] = useState(0);

  useEffect(() => {
    void loadWords();
  }, [loadWords]);

  const selectedIds = useMemo(() => new Set(selectedWordIds), [selectedWordIds]);
  const selectedDeck = decks.find((deck) => deck.id === selectedDeckId) ?? null;
  const pageCount = Math.max(1, Math.ceil(words.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const visibleWords = words.slice(
    currentPage * PAGE_SIZE,
    (currentPage + 1) * PAGE_SIZE,
  );
  const fillBlankQuestions = questions.filter(
    (question): question is QuizQuestion => question.type === 'fill_blank',
  );
  const spellingQuestions = questions.filter(
    (question): question is SpellingQuestion => question.type === 'unscramble',
  );
  const listeningQuestions = questions.filter(
    (question): question is ListeningQuestion => question.type === 'listening',
  );
  const multipleChoiceReview = useMemo(
    () => exerciseType === 'fill_blank'
      ? buildMultipleChoiceReview(fillBlankQuestions, answers, words)
      : undefined,
    [answers, exerciseType, fillBlankQuestions, words],
  );
  const listeningReview = useMemo(
    () => exerciseType === 'listening'
      ? buildListeningReview(listeningQuestions, answers, words)
      : undefined,
    [answers, exerciseType, listeningQuestions, words],
  );

  if (phase === 'choose_type') {
    return (
      <ExerciseTypeChooser
        selectedCount={selectedWordIds.length}
        error={error}
        onSelect={(type) => void startExercise(type)}
        onBack={returnToSelection}
      />
    );
  }

  if (phase === 'preparing') {
    const percentage = preparationTotal > 0
      ? Math.round((preparationCompleted / preparationTotal) * 100)
      : 0;
    return (
      <div className="p-8 max-w-2xl mx-auto">
        <div className="bg-surface rounded-xl border border-surface-lighter p-12 text-center space-y-6">
          <div className="mx-auto h-14 w-14 rounded-full border-4 border-surface-lighter border-t-primary animate-spin" />
          <div>
            <h2 className="text-2xl font-bold mb-2">Preparing your exercise</h2>
            <p className="text-text-muted text-sm">
              VocabMaster is creating and validating fill-in-the-blank questions for your selected words.
            </p>
          </div>
          <div className="space-y-2">
            <div className="flex justify-between text-xs text-text-dim">
              <span>Validated {preparationCompleted} of {preparationTotal}</span>
              <span>{percentage}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-surface-light">
              <div
                className="h-full rounded-full bg-primary transition-all duration-300"
                style={{ width: `${percentage}%` }}
              />
            </div>
          </div>
          <p className="text-xs text-text-dim">Invalid questions are automatically retried or safely replaced.</p>
        </div>
      </div>
    );
  }

  if (phase === 'quiz') {
    return (
      <div className="p-8">
        <div className="mb-6 flex items-center justify-between gap-4">
          <h2 className="text-2xl font-bold">Exercises</h2>
          <button
            type="button"
            onClick={finishExercise}
            className="rounded-lg border border-danger/50 px-4 py-2 text-sm font-medium text-danger transition-colors hover:bg-danger/10 cursor-pointer"
          >
            Finish exercise
          </button>
        </div>
        {exerciseType === 'unscramble' ? (
          <UnscrambleQuestionCard
            questions={spellingQuestions}
            currentIndex={currentIndex}
            selectedAnswer={selectedAnswer}
            answerCorrect={answerCorrect}
            onAnswer={answerQuestion}
            onNext={nextQuestion}
          />
        ) : exerciseType === 'listening' ? (
          <ListeningQuestionCard
            questions={listeningQuestions}
            currentIndex={currentIndex}
            selectedAnswer={selectedAnswer}
            answerCorrect={answerCorrect}
            onAnswer={answerQuestion}
            onNext={nextQuestion}
          />
        ) : (
          <QuizQuestionCard
            questions={fillBlankQuestions}
            currentIndex={currentIndex}
            selectedAnswer={selectedAnswer}
            answerCorrect={answerCorrect}
            onAnswer={answerQuestion}
            onNext={nextQuestion}
          />
        )}
      </div>
    );
  }

  if (phase === 'results') {
    return (
      <div className="p-8">
        <QuizResultsPanel
          answers={answers}
          onDone={returnToSelection}
          title={finishedEarly
            ? 'Exercise Finished'
            : exerciseType === 'unscramble'
              ? 'Spelling Exercise Complete!'
              : exerciseType === 'listening'
                ? 'Listening Exercise Complete!'
                : 'Exercise Complete!'}
          doneLabel="Back to word selection"
          reviewItems={multipleChoiceReview}
          listeningReviewItems={listeningReview}
        />
      </div>
    );
  }

  return (
    <div className="p-8 max-w-6xl mx-auto space-y-6">
      <div className="flex items-start justify-between gap-6">
        <div>
          <h2 className="text-2xl font-bold mb-1">Exercises</h2>
          <p className="text-text-dim text-sm">
            Choose words manually or practise an entire saved deck, then select an exercise type.
          </p>
        </div>
        <div className="shrink-0 rounded-xl border border-surface-lighter bg-surface px-4 py-3 text-right">
          <p className="text-2xl font-bold text-success">{selectedWordIds.length}</p>
          <p className="text-xs text-text-dim">selected</p>
        </div>
      </div>

      <div className="inline-flex rounded-xl border border-surface-lighter bg-surface p-1">
        <button
          type="button"
          onClick={() => {
            setSelectionSource('words');
            setPage(0);
          }}
          className={`rounded-lg px-5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
            selectionSource === 'words'
              ? 'bg-primary text-white'
              : 'text-text-muted hover:bg-surface-light hover:text-text'
          }`}
        >
          Choose words
        </button>
        <button
          type="button"
          onClick={() => setSelectionSource('deck')}
          className={`rounded-lg px-5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
            selectionSource === 'deck'
              ? 'bg-primary text-white'
              : 'text-text-muted hover:bg-surface-light hover:text-text'
          }`}
        >
          Use a deck
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-text-muted">
          {selectionSource === 'words'
            ? 'Newest words first · 25 words per page'
            : selectedDeck
              ? `${selectedDeck.name} · ${selectedDeck.word_count} words`
              : 'Select one saved deck to practise all of its words'}
        </p>
        <div className="flex items-center gap-2">
          {selectedWordIds.length > 0 && (
            <button
              type="button"
              onClick={clearSelection}
              className="rounded-lg px-3 py-2 text-sm text-text-muted hover:bg-surface-light hover:text-text cursor-pointer"
            >
              Clear selection
            </button>
          )}
          <button
            type="button"
            onClick={continueToExerciseType}
            disabled={selectedWordIds.length < 2}
            className="rounded-lg bg-primary px-5 py-2.5 font-medium text-white hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
          >
            Continue
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      {loadingWords && words.length === 0 && decks.length === 0 ? (
        <div className="py-16 text-center text-text-dim">Loading your vocabulary…</div>
      ) : selectionSource === 'deck' ? (
        decks.length === 0 ? (
          <div className="rounded-xl border border-dashed border-surface-lighter py-16 text-center text-text-dim">
            Create a deck with at least two words in the Decks section first.
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-4">
            {decks.map((deck) => {
              const selected = selectedDeckId === deck.id;
              const usable = deck.word_count >= 2;
              return (
                <button
                  key={deck.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => void selectDeck(deck.id)}
                  className={`relative min-h-32 rounded-xl border p-5 text-left transition-all cursor-pointer ${
                    selected
                      ? 'border-success bg-success/20 ring-2 ring-success/40'
                      : 'border-surface-lighter bg-surface hover:border-primary hover:bg-surface-light'
                  }`}
                >
                  {selected && (
                    <span className="absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-full bg-success text-sm font-bold text-white">
                      ✓
                    </span>
                  )}
                  <span className="block pr-8 text-base font-semibold text-text">{deck.name}</span>
                  <span className={`mt-3 inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                    usable ? 'bg-success/15 text-success' : 'bg-warning/15 text-warning'
                  }`}>
                    {deck.word_count} {deck.word_count === 1 ? 'word' : 'words'}
                  </span>
                  {!usable && (
                    <span className="mt-3 block text-xs text-warning">Needs at least two words</span>
                  )}
                </button>
              );
            })}
          </div>
        )
      ) : words.length === 0 ? (
        <div className="rounded-xl border border-dashed border-surface-lighter py-16 text-center text-text-dim">
          Add some vocabulary before starting an exercise.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-5 gap-3">
            {visibleWords.map((word) => {
              const selected = selectedIds.has(word.id);
              return (
                <button
                  key={word.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleWord(word.id)}
                  className={`relative min-h-24 min-w-0 rounded-xl border p-3 text-left transition-all cursor-pointer ${
                    selected
                      ? 'border-success bg-success/20 text-text ring-2 ring-success/40'
                      : 'border-surface-lighter bg-surface hover:border-primary hover:bg-surface-light'
                  }`}
                >
                  {selected && (
                    <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-success text-xs font-bold text-white">
                      ✓
                    </span>
                  )}
                  <span className="block pr-5 text-sm font-semibold leading-snug text-text break-words">
                    {word.word}
                  </span>
                  {word.translation && (
                    <span className="mt-1 block truncate text-xs text-text-muted">{word.translation}</span>
                  )}
                  <span className="mt-2 block text-[10px] text-text-dim">{formatAddedDate(word.created_at)}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between border-t border-surface-lighter pt-4">
            <button
              type="button"
              onClick={() => setPage((current) => Math.max(0, current - 1))}
              disabled={currentPage === 0}
              className="rounded-lg border border-surface-lighter px-4 py-2 text-sm text-text-muted hover:text-text disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
            >
              Previous
            </button>
            <label className="flex items-center gap-2 text-sm text-text-muted">
              <span>Page</span>
              <select
                value={currentPage}
                onChange={(event) => setPage(Number(event.target.value))}
                className="rounded-lg border border-surface-lighter bg-surface px-3 py-2 text-text focus:border-primary focus:outline-none"
              >
                {Array.from({ length: pageCount }, (_, index) => (
                  <option key={index} value={index}>{index + 1}</option>
                ))}
              </select>
              <span>of {pageCount}</span>
            </label>
            <button
              type="button"
              onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))}
              disabled={currentPage >= pageCount - 1}
              className="rounded-lg border border-surface-lighter px-4 py-2 text-sm text-text-muted hover:text-text disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        </>
      )}
    </div>
  );
}
