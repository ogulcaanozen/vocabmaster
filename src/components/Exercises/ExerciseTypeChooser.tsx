import type { ExerciseType } from '../../stores/exerciseStore';
import { useLanguageStore } from '../../stores/languageStore';

interface ExerciseTypeChooserProps {
  selectedCount: number;
  error: string | null;
  onSelect: (exerciseType: ExerciseType) => void;
  onBack: () => void;
}

export function ExerciseTypeChooser({
  selectedCount,
  error,
  onSelect,
  onBack,
}: ExerciseTypeChooserProps) {
  const learningLanguage = useLanguageStore((state) => state.pair.learningLanguage);
  return (
    <div className="p-8 max-w-4xl mx-auto space-y-7">
      <div>
        <button
          type="button"
          onClick={onBack}
          className="mb-5 text-sm text-text-muted hover:text-text cursor-pointer"
        >
          ← Back to word selection
        </button>
        <h2 className="text-2xl font-bold mb-1">Choose an exercise type</h2>
        <p className="text-sm text-text-dim">
          You selected {selectedCount} word{selectedCount === 1 ? '' : 's'}. How would you like to practise?
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        <button
          type="button"
          onClick={() => onSelect('fill_blank')}
          className="group rounded-2xl border border-surface-lighter bg-surface p-6 text-left transition-all hover:-translate-y-1 hover:border-primary hover:bg-surface-light hover:shadow-xl cursor-pointer"
        >
          <span className="mb-5 block rounded-xl border border-surface-lighter bg-bg/40 p-5 text-center text-lg text-text">
            The athlete <span className="font-bold text-primary-light">___</span> to illness.
          </span>
          <span className="block text-xl font-semibold text-text">Fill in the Blank</span>
          <span className="mt-2 block text-sm leading-relaxed text-text-muted">
            Use meaning and sentence context to choose the missing vocabulary term.
          </span>
          <span className="mt-5 inline-flex items-center text-sm font-medium text-primary-light">
            Choose fill in the blank <span className="ml-2 transition-transform group-hover:translate-x-1">→</span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelect('unscramble')}
          className="group rounded-2xl border border-surface-lighter bg-surface p-6 text-left transition-all hover:-translate-y-1 hover:border-success hover:bg-surface-light hover:shadow-xl cursor-pointer"
        >
          <span className="mb-5 flex min-h-17 items-center justify-center gap-2 rounded-xl border border-surface-lighter bg-bg/40 p-4">
            {['R', 'W', 'I', 'T', 'E'].map((letter, index) => (
              <span
                key={index}
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-success/50 bg-success/10 font-bold text-success"
              >
                {letter}
              </span>
            ))}
          </span>
          <span className="block text-xl font-semibold text-text">Unscramble the Word</span>
          <span className="mt-2 block text-sm leading-relaxed text-text-muted">
              Drag jumbled letters into the correct order to practise {learningLanguage} spelling.
          </span>
          <span className="mt-5 inline-flex items-center text-sm font-medium text-success">
            Choose word unscramble <span className="ml-2 transition-transform group-hover:translate-x-1">→</span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelect('listening')}
          disabled={learningLanguage !== 'English'}
          className="group rounded-2xl border border-surface-lighter bg-surface p-6 text-left transition-all hover:-translate-y-1 hover:border-warning hover:bg-surface-light hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 cursor-pointer"
        >
          <span className="mb-5 flex min-h-17 items-center justify-center rounded-xl border border-surface-lighter bg-bg/40 p-4">
            <span className="flex h-12 w-12 items-center justify-center rounded-full border border-warning/50 bg-warning/10 text-2xl text-warning">
              🔊
            </span>
          </span>
          <span className="block text-xl font-semibold text-text">Listening Dictation</span>
          <span className="mt-2 block text-sm leading-relaxed text-text-muted">
            Hear Bella pronounce a word, then type the word you heard.
          </span>
          <span className="mt-5 inline-flex items-center text-sm font-medium text-warning">
            {learningLanguage === 'English'
              ? 'Choose listening dictation'
              : 'Available for English learning words'}
            {learningLanguage === 'English' && (
              <span className="ml-2 transition-transform group-hover:translate-x-1">→</span>
            )}
          </span>
        </button>
      </div>
    </div>
  );
}
