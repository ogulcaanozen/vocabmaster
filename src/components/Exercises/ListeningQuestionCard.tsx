import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import {
  correctListeningLetterPositions,
  isListeningAnswerCorrect,
  type ListeningQuestion,
} from '../../lib/listeningExercise';
import { pronunciationKey, usePronunciationStore } from '../../stores/pronunciationStore';

interface ListeningQuestionCardProps {
  questions: ListeningQuestion[];
  currentIndex: number;
  selectedAnswer: string | null;
  answerCorrect: boolean | null;
  onAnswer: (answer: string) => void;
  onNext: () => void;
}

interface ListeningQuestionProps extends Omit<ListeningQuestionCardProps, 'questions'> {
  question: ListeningQuestion;
  totalQuestions: number;
}

function SpeakerIcon({ playing }: { playing: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-6 w-6 fill-none stroke-current">
      <path
        d="M11 5 6.8 8.5H3.5v7h3.3L11 19V5Z"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M14.5 9a4.2 4.2 0 0 1 0 6"
        strokeWidth="1.8"
        strokeLinecap="round"
        className={playing ? 'animate-pulse' : ''}
      />
      <path
        d="M17.5 6.5a7.7 7.7 0 0 1 0 11"
        strokeWidth="1.8"
        strokeLinecap="round"
        className={playing ? 'animate-pulse' : ''}
      />
    </svg>
  );
}

function isLetter(character: string): boolean {
  return /^\p{L}$/u.test(character);
}

function ListeningQuestionView({
  question,
  totalQuestions,
  currentIndex,
  selectedAnswer,
  answerCorrect,
  onAnswer,
  onNext,
}: ListeningQuestionProps) {
  const correctCharacters = Array.from(question.correctWord);
  const letterIndices = correctCharacters.flatMap((character, index) => (
    isLetter(character) ? [index] : []
  ));
  const [draftCharacters, setDraftCharacters] = useState(() => (
    correctCharacters.map((character) => isLetter(character) ? '' : character)
  ));
  const [lockedPositions, setLockedPositions] = useState<Set<number>>(() => new Set());
  const [incorrectAttempts, setIncorrectAttempts] = useState(0);
  const [lastWrongAnswer, setLastWrongAnswer] = useState('');
  const [answerRevealed, setAnswerRevealed] = useState(false);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const key = pronunciationKey(question.correctWord);
  const activeKey = usePronunciationStore((state) => state.activeKey);
  const pronunciationStatus = usePronunciationStore((state) => state.status);
  const pronunciationError = usePronunciationStore((state) => state.error);
  const speak = usePronunciationStore((state) => state.speak);
  const stop = usePronunciationStore((state) => state.stop);
  const active = activeKey === key;
  const loadingAudio = active && pronunciationStatus === 'loading';
  const playingAudio = active && pronunciationStatus === 'playing';
  const audioFailed = active && pronunciationStatus === 'error';
  const answered = selectedAnswer !== null;
  const complete = letterIndices.every((index) => Boolean(draftCharacters[index]));
  const progress = ((currentIndex + 1) / totalQuestions) * 100;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void speak(question.correctWord);
    }, 0);
    return () => {
      window.clearTimeout(timer);
      stop();
    };
  }, [question.correctWord, speak, stop]);

  useEffect(() => {
    if (answerCorrect !== true) return;
    const timer = window.setTimeout(onNext, 1100);
    return () => window.clearTimeout(timer);
  }, [answerCorrect, onNext]);

  const replayPronunciation = () => {
    stop();
    void speak(question.correctWord);
  };

  const editableIndices = () => letterIndices.filter((index) => !lockedPositions.has(index));

  const focusPosition = (index: number | undefined) => {
    if (index === undefined) return;
    window.setTimeout(() => inputRefs.current[index]?.focus(), 0);
  };

  const updatePosition = (index: number, rawValue: string) => {
    if (answered || lockedPositions.has(index)) return;
    const enteredLetters = Array.from(rawValue).filter(isLetter);
    if (enteredLetters.length === 0) {
      setDraftCharacters((current) => current.map(
        (character, characterIndex) => characterIndex === index ? '' : character,
      ));
      return;
    }

    const targets = editableIndices().filter((target) => target >= index);
    const filledTargets = targets.slice(0, enteredLetters.length);
    const lastFilledIndex = filledTargets[filledTargets.length - 1] ?? index;
    setDraftCharacters((current) => {
      const next = [...current];
      enteredLetters.forEach((letter, letterIndex) => {
        const target = targets[letterIndex];
        if (target === undefined) return;
        next[target] = letter;
      });
      return next;
    });
    focusPosition(editableIndices().find((target) => target > lastFilledIndex));
  };

  const handlePositionKeyDown = (event: KeyboardEvent<HTMLInputElement>, index: number) => {
    const editable = editableIndices();
    const editablePosition = editable.indexOf(index);

    if (event.key === 'Backspace') {
      event.preventDefault();
      if (draftCharacters[index]) {
        setDraftCharacters((current) => current.map(
          (character, characterIndex) => characterIndex === index ? '' : character,
        ));
        return;
      }
      const previous = editable[editablePosition - 1];
      if (previous !== undefined) {
        setDraftCharacters((current) => current.map(
          (character, characterIndex) => characterIndex === previous ? '' : character,
        ));
        focusPosition(previous);
      }
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      focusPosition(editable[editablePosition - 1]);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      focusPosition(editable[editablePosition + 1]);
    }
  };

  const submitAnswer = (event: FormEvent) => {
    event.preventDefault();
    if (!complete || answered) return;
    const answer = draftCharacters.join('');
    if (isListeningAnswerCorrect(answer, question.correctWord, 'English')) {
      setLockedPositions(new Set(letterIndices));
      onAnswer(answer);
      return;
    }

    const nextLockedPositions = new Set([
      ...lockedPositions,
      ...correctListeningLetterPositions(answer, question.correctWord, 'English'),
    ]);
    setLockedPositions(nextLockedPositions);
    setDraftCharacters(correctCharacters.map((character, index) => {
      if (!isLetter(character)) return character;
      return nextLockedPositions.has(index) ? character : '';
    }));
    setIncorrectAttempts((current) => current + 1);
    setLastWrongAnswer(answer);
    focusPosition(letterIndices.find((index) => !nextLockedPositions.has(index)));
  };

  const revealAnswer = () => {
    if (!lastWrongAnswer || answered) return;
    setAnswerRevealed(true);
    setLockedPositions(new Set(letterIndices));
    setDraftCharacters(correctCharacters);
    onAnswer(lastWrongAnswer);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex justify-between text-sm text-text-dim">
        <span>Question {currentIndex + 1} of {totalQuestions}</span>
        <span>{Math.round(progress)}%</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-surface-light">
        <div
          className="h-full rounded-full bg-primary transition-all duration-300"
          style={{ width: `${progress}%` }}
        />
      </div>

      <div className={`rounded-xl border border-surface-lighter bg-surface p-8 ${
        answerCorrect === true
          ? 'quiz-correct-pop'
          : answerCorrect === false
            ? 'quiz-wrong-shake'
            : ''
      }`}>
        <p className="text-xs uppercase tracking-wider text-text-dim">Listening dictation</p>
        <h3 className="mt-2 text-xl font-semibold text-text">Listen and type the word</h3>
        <p className="mt-1 text-sm text-text-muted">
          The pronunciation plays once automatically. Use the button to hear it again.
        </p>

        <div className="mt-8 flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={replayPronunciation}
            className={`flex min-w-56 items-center justify-center gap-3 rounded-xl border px-6 py-4 font-medium transition-all cursor-pointer ${
              audioFailed
                ? 'border-danger/50 bg-danger/10 text-danger'
                : active
                  ? 'border-primary bg-primary/20 text-primary-light'
                  : 'border-primary/50 bg-primary/10 text-primary-light hover:border-primary hover:bg-primary/20'
            }`}
            aria-label={`Play pronunciation for question ${currentIndex + 1}`}
          >
            {loadingAudio ? (
              <span className="h-6 w-6 animate-spin rounded-full border-2 border-current border-t-transparent" />
            ) : (
              <SpeakerIcon playing={playingAudio} />
            )}
            <span>
              {loadingAudio
                ? 'Preparing audio…'
                : playingAudio
                  ? 'Playing…'
                  : audioFailed
                    ? 'Try pronunciation again'
                    : 'Play pronunciation'}
            </span>
          </button>
          {audioFailed && (
            <p role="alert" className="text-center text-xs text-danger">
              {pronunciationError ?? 'The pronunciation could not be played.'}
            </p>
          )}
        </div>

        <form onSubmit={submitAnswer} className="mt-8 space-y-4">
          <fieldset>
            <legend className="mb-3 text-xs font-medium uppercase tracking-wider text-text-dim">
              Your answer
            </legend>
            <div className="flex min-h-20 flex-wrap items-center justify-center gap-2 rounded-xl border border-surface-lighter bg-surface-light/30 p-4">
              {correctCharacters.map((character, index) => {
                if (!isLetter(character)) {
                  if (/\s/u.test(character)) {
                    return <span key={index} className="w-3 sm:w-5" aria-hidden="true" />;
                  }
                  return (
                    <span
                      key={index}
                      className="flex h-13 w-7 items-center justify-center text-2xl font-bold text-text-muted"
                    >
                      {character}
                    </span>
                  );
                }

                const locked = lockedPositions.has(index);
                return (
                  <input
                    key={index}
                    ref={(element) => {
                      inputRefs.current[index] = element;
                    }}
                    type="text"
                    value={draftCharacters[index] ?? ''}
                    onChange={(event) => updatePosition(index, event.target.value)}
                    onKeyDown={(event) => handlePositionKeyDown(event, index)}
                    onFocus={(event) => event.currentTarget.select()}
                    disabled={answered || locked}
                    autoFocus={index === letterIndices[0]}
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    aria-label={`Letter position ${letterIndices.indexOf(index) + 1}`}
                    className={`h-13 w-10 rounded-lg border-2 text-center text-xl font-bold focus:outline-none sm:h-14 sm:w-11 ${
                      answerCorrect === true || locked
                        ? 'border-success bg-success/20 text-success'
                        : answerRevealed
                          ? 'border-danger bg-danger/10 text-text'
                          : 'border-surface-lighter bg-bg/40 text-text focus:border-primary'
                    } disabled:cursor-default`}
                  />
                );
              })}
            </div>
          </fieldset>

          {!answered && (
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={!complete}
                className="rounded-lg bg-primary px-6 py-3 font-medium text-white hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                {incorrectAttempts > 0 ? 'Check again' : 'Check answer'}
              </button>
            </div>
          )}
        </form>

        {answered && (answerCorrect || answerRevealed) && (
          <div className={`mt-6 rounded-lg border px-4 py-4 quiz-feedback-pop ${
            answerCorrect
              ? 'border-success/40 bg-success/10'
              : 'border-danger/40 bg-danger/10'
          }`} role="status">
            <p className={`text-sm font-medium ${answerCorrect ? 'text-success' : 'text-danger'}`}>
              {answerCorrect
                ? `Correct — “${question.correctWord}”. Moving to the next question…`
                : `The word was “${question.correctWord}”.`}
            </p>
            {(question.translation || question.definition || question.partOfSpeech) && (
              <div className="mt-3 border-t border-current/15 pt-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  {question.translation && (
                    <span className="font-semibold text-text">{question.translation}</span>
                  )}
                  {question.partOfSpeech && (
                    <span className="rounded bg-primary/15 px-2 py-0.5 text-xs text-primary-light">
                      {question.partOfSpeech}
                    </span>
                  )}
                </div>
                {question.definition && (
                  <p className="mt-1 leading-relaxed text-text-muted">{question.definition}</p>
                )}
              </div>
            )}
          </div>
        )}

        {incorrectAttempts > 0 && !answered && (
          <div className="mt-6 rounded-lg border border-danger/40 bg-danger/10 px-4 py-4 quiz-feedback-pop">
            <p className="text-sm font-medium text-danger">That answer is not correct.</p>
            <p className="mt-1 text-sm text-text-muted">
              {lockedPositions.size > 0
                ? `${lockedPositions.size} correctly positioned ${lockedPositions.size === 1 ? 'letter is' : 'letters are'} locked in green.`
                : 'No letters were in the correct position yet.'}
              {' '}Replay the pronunciation and complete the remaining spaces, or reveal the answer when ready.
            </p>
            <button
              type="button"
              onClick={revealAnswer}
              className="mt-4 rounded-lg border border-danger/50 px-5 py-2.5 text-sm font-medium text-danger transition-colors hover:bg-danger/10 cursor-pointer"
            >
              Reveal answer
            </button>
          </div>
        )}

        {answerCorrect === false && answerRevealed && (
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

export function ListeningQuestionCard(props: ListeningQuestionCardProps) {
  const question = props.questions[props.currentIndex];
  if (!question) return <div className="text-text-dim">Loading listening exercise…</div>;

  return (
    <ListeningQuestionView
      key={`${question.wordId}:${props.currentIndex}`}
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
