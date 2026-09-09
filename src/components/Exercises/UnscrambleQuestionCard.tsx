import { useEffect, useMemo, useState, type DragEvent } from 'react';
import {
  applySpellingClue,
  assembleSpellingAnswer,
  createJumbledLetters,
  spellingLetterCount,
  type SpellingLetter,
  type SpellingQuestion,
} from '../../lib/spellingExercise';

interface UnscrambleQuestionCardProps {
  questions: SpellingQuestion[];
  currentIndex: number;
  selectedAnswer: string | null;
  answerCorrect: boolean | null;
  onAnswer: (answer: string) => void;
  onNext: () => void;
}

interface UnscrambleQuestionProps extends Omit<UnscrambleQuestionCardProps, 'questions'> {
  question: SpellingQuestion;
  totalQuestions: number;
}

function isLetter(character: string): boolean {
  return /^\p{L}$/u.test(character);
}

function UnscrambleQuestion({
  question,
  totalQuestions,
  currentIndex,
  selectedAnswer,
  answerCorrect,
  onAnswer,
  onNext,
}: UnscrambleQuestionProps) {
  const [letters] = useState(() => createJumbledLetters(question.correctWord));
  const [placedLetters, setPlacedLetters] = useState<Array<SpellingLetter | null>>(
    () => Array.from({ length: spellingLetterCount(question.correctWord) }, () => null),
  );
  const [revealedSlots, setRevealedSlots] = useState<Set<number>>(() => new Set());
  const answered = selectedAnswer !== null;
  const complete = placedLetters.every(Boolean);
  const progress = ((currentIndex + 1) / totalQuestions) * 100;
  const placedIds = useMemo(
    () => new Set(placedLetters.flatMap((letter) => letter ? [letter.id] : [])),
    [placedLetters],
  );
  const availableLetters = letters.filter((letter) => !placedIds.has(letter.id));
  const nextClueSlot = placedLetters.findIndex((_letter, index) => !revealedSlots.has(index));
  const movablePlacedLetterCount = placedLetters.reduce(
    (count, letter, index) => count + (letter && !revealedSlots.has(index) ? 1 : 0),
    0,
  );

  useEffect(() => {
    if (answerCorrect !== true) return;
    const timer = window.setTimeout(onNext, 900);
    return () => window.clearTimeout(timer);
  }, [answerCorrect, onNext]);

  const placeLetter = (letterId: string, targetIndex: number) => {
    if (answered || revealedSlots.has(targetIndex)) return;
    const letter = letters.find((item) => item.id === letterId);
    if (!letter) return;

    setPlacedLetters((current) => {
      const sourceIndex = current.findIndex((item) => item?.id === letterId);
      if (sourceIndex >= 0 && revealedSlots.has(sourceIndex)) return current;
      if (sourceIndex === targetIndex) return current;
      const next = [...current];
      const displaced = next[targetIndex] ?? null;
      next[targetIndex] = letter;
      if (sourceIndex >= 0) next[sourceIndex] = displaced;
      return next;
    });
  };

  const removeLetter = (letterId: string) => {
    if (answered) return;
    setPlacedLetters((current) => {
      const sourceIndex = current.findIndex((letter) => letter?.id === letterId);
      if (sourceIndex < 0 || revealedSlots.has(sourceIndex)) return current;
      return current.map((letter) => letter?.id === letterId ? null : letter);
    });
  };

  const placeInFirstAvailableSlot = (letterId: string) => {
    const firstOpen = placedLetters.findIndex((letter) => letter === null);
    if (firstOpen >= 0) placeLetter(letterId, firstOpen);
  };

  const handleDragStart = (event: DragEvent<HTMLElement>, letterId: string) => {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', letterId);
  };

  const handleSlotDrop = (event: DragEvent<HTMLDivElement>, slotIndex: number) => {
    event.preventDefault();
    placeLetter(event.dataTransfer.getData('text/plain'), slotIndex);
  };

  const handleBankDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    removeLetter(event.dataTransfer.getData('text/plain'));
  };

  const submitAnswer = () => {
    if (!complete || answered) return;
    onAnswer(assembleSpellingAnswer(question.correctWord, placedLetters));
  };

  const revealNextLetter = () => {
    if (answered || nextClueSlot < 0) return;
    setPlacedLetters((current) => applySpellingClue(letters, current, nextClueSlot));
    setRevealedSlots((current) => new Set(current).add(nextClueSlot));
  };

  let letterSlotIndex = 0;
  const answerSlots = Array.from(question.correctWord).map((character, characterIndex) => {
    if (!isLetter(character)) {
      if (/\s/u.test(character)) {
        return <span key={characterIndex} className="w-3 sm:w-5" aria-hidden="true" />;
      }
      return (
        <span
          key={characterIndex}
          className="flex h-13 w-7 items-center justify-center text-2xl font-bold text-text-muted"
        >
          {character}
        </span>
      );
    }

    const slotIndex = letterSlotIndex;
    letterSlotIndex += 1;
    const placed = placedLetters[slotIndex];
    const slotClass = answerCorrect === true
      ? 'border-success bg-success/15'
      : answerCorrect === false
        ? 'border-danger bg-danger/15'
        : revealedSlots.has(slotIndex)
          ? 'border-warning bg-warning/15'
        : placed
          ? 'border-primary bg-primary/15'
          : 'border-dashed border-surface-lighter bg-bg/30';

    return (
      <div
        key={characterIndex}
        role="group"
        aria-label={'Letter position ' + (slotIndex + 1)}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => handleSlotDrop(event, slotIndex)}
        className={slotClass + ' flex h-13 w-11 items-center justify-center rounded-xl border-2 transition-colors sm:h-14 sm:w-12'}
      >
        {placed ? (
          <button
            type="button"
            draggable={!answered && !revealedSlots.has(slotIndex)}
            onDragStart={(event) => handleDragStart(event, placed.id)}
            onClick={() => removeLetter(placed.id)}
            disabled={answered || revealedSlots.has(slotIndex)}
            className="flex h-full w-full items-center justify-center rounded-lg text-xl font-bold uppercase text-text cursor-grab active:cursor-grabbing disabled:cursor-default"
            aria-label={revealedSlots.has(slotIndex)
              ? 'Clue letter ' + placed.letter + '. This letter is locked.'
              : 'Placed letter ' + placed.letter + '. Click to return it.'}
            title={revealedSlots.has(slotIndex) ? 'Revealed by clue' : undefined}
          >
            {placed.letter}
          </button>
        ) : (
          <span className="text-xs text-text-dim" aria-hidden="true">drop</span>
        )}
      </div>
    );
  });

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex justify-between text-sm text-text-dim">
        <span>Question {currentIndex + 1} of {totalQuestions}</span>
        <span>{Math.round(progress)}%</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-surface-light">
        <div
          className="h-full rounded-full bg-primary transition-all duration-300"
          style={{ width: progress + '%' }}
        />
      </div>

      <div
        className={
          'rounded-xl border border-surface-lighter bg-surface p-6 sm:p-8 '
          + (answerCorrect === true
            ? 'quiz-correct-pop'
            : answerCorrect === false
              ? 'quiz-wrong-shake'
              : '')
        }
      >
        <p className="text-xs uppercase tracking-wider text-text-dim">Unscramble the word</p>
        <h3 className="mt-2 text-xl font-semibold text-text">Put the letters in the correct order</h3>
        <p className="mt-1 text-sm text-text-muted">
          Drag each letter into a slot. You can also click letters to place or remove them.
        </p>

        {(question.translation || question.definition || question.partOfSpeech) && (
          <div className="mt-5 rounded-lg border border-surface-lighter bg-bg/30 px-4 py-3 text-sm">
            <span className="text-xs uppercase tracking-wider text-text-dim">Hint</span>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
              {question.translation && (
                <span className="font-medium text-text">{question.translation}</span>
              )}
              {question.partOfSpeech && (
                <span className="rounded bg-primary/15 px-2 py-0.5 text-xs text-primary-light">
                  {question.partOfSpeech}
                </span>
              )}
            </div>
            {question.definition && (
              <p className="mt-1 text-xs leading-relaxed text-text-muted">{question.definition}</p>
            )}
          </div>
        )}

        <div className="mt-7">
          <p className="mb-2 text-xs font-medium uppercase tracking-wider text-text-dim">
            Your answer
          </p>
          <div
            className="flex min-h-20 flex-wrap items-center justify-center gap-2 rounded-xl border border-surface-lighter bg-surface-light/30 p-4"
          >
            {answerSlots}
          </div>
        </div>

        <div className="mt-7">
          <p className="mb-2 text-xs font-medium uppercase tracking-wider text-text-dim">
            Jumbled letters
          </p>
          <div
            onDragOver={(event) => event.preventDefault()}
            onDrop={handleBankDrop}
            className="flex min-h-22 flex-wrap items-center justify-center gap-3 rounded-xl border border-dashed border-surface-lighter bg-bg/30 p-4"
          >
            {availableLetters.length > 0 ? availableLetters.map((letter) => (
              <button
                key={letter.id}
                type="button"
                draggable={!answered}
                onDragStart={(event) => handleDragStart(event, letter.id)}
                onClick={() => placeInFirstAvailableSlot(letter.id)}
                disabled={answered}
                className="flex h-12 w-12 items-center justify-center rounded-xl border border-primary/50 bg-primary/10 text-xl font-bold uppercase text-primary-light shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary hover:bg-primary/20 cursor-grab active:cursor-grabbing disabled:cursor-default"
                aria-label={'Available letter ' + letter.letter + '. Click to place it.'}
              >
                {letter.letter}
              </button>
            )) : (
              <span className="text-sm text-text-dim">
                {answered ? 'Answer submitted' : 'All letters are in the answer area'}
              </span>
            )}
          </div>
        </div>

        {!answered && (
          <div className="mt-6 flex items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={revealNextLetter}
                disabled={nextClueSlot < 0}
                className="rounded-lg border border-warning/50 bg-warning/10 px-4 py-2.5 text-sm font-medium text-warning transition-colors hover:bg-warning/20 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                💡 Clue
              </button>
              <button
                type="button"
                onClick={() => setPlacedLetters((current) => current.map(
                  (letter, index) => revealedSlots.has(index) ? letter : null,
                ))}
                disabled={movablePlacedLetterCount === 0}
                className="rounded-lg px-4 py-2.5 text-sm text-text-muted hover:bg-surface-light hover:text-text disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                Clear
              </button>
              <span className="text-xs text-text-dim">
                Clues reveal and lock letters from the left.
              </span>
            </div>
            <button
              type="button"
              onClick={submitAnswer}
              disabled={!complete}
              className="rounded-lg bg-primary px-6 py-3 font-medium text-white hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
            >
              Check spelling
            </button>
          </div>
        )}

        {answered && (
          <div
            role="status"
            className={
              'mt-6 rounded-lg border px-4 py-3 text-sm font-medium quiz-feedback-pop '
              + (answerCorrect
                ? 'border-success/40 bg-success/10 text-success'
                : 'border-danger/40 bg-danger/10 text-danger')
            }
          >
            {answerCorrect
              ? 'Correct! Moving to the next question…'
              : (
                <span>
                  Not quite. The correct spelling is <strong>“{question.correctWord}”</strong>.
                </span>
              )}
          </div>
        )}

        {answerCorrect === false && (
          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={onNext}
              className="rounded-lg bg-primary px-6 py-3 font-medium text-white hover:bg-primary-dark cursor-pointer"
            >
              {currentIndex + 1 >= totalQuestions ? 'See results' : 'Next question'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export function UnscrambleQuestionCard(props: UnscrambleQuestionCardProps) {
  const question = props.questions[props.currentIndex];
  if (!question) return <div className="text-text-dim">Loading spelling exercise…</div>;

  return (
    <UnscrambleQuestion
      key={question.wordId + ':' + props.currentIndex}
      question={question}
      totalQuestions={props.questions.length}
      currentIndex={props.currentIndex}
      selectedAnswer={props.selectedAnswer}
      answerCorrect={props.answerCorrect}
      onAnswer={props.onAnswer}
      onNext={props.onNext}
    />
  );
}
