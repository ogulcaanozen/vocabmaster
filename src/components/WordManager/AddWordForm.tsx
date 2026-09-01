import { useState } from 'react';
import { useWordStore } from '../../stores/wordStore';
import { useLanguageStore } from '../../stores/languageStore';

export function AddWordForm() {
  const [word, setWord] = useState('');
  const [unknownWord, setUnknownWord] = useState<string | null>(null);
  const { addWord, loading, error, clearError } = useWordStore();
  const pair = useLanguageStore((state) => state.pair);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = word.trim();
    if (!trimmed) return;

    const result = await addWord(trimmed);
    if (result === 'added') {
      setWord('');
      setUnknownWord(null);
    } else if (result === 'needs_confirmation') {
      setUnknownWord(trimmed);
    }
  };

  const handleAddAnyway = async () => {
    if (!unknownWord) return;

    const result = await addWord(unknownWord, { allowUnknown: true });
    if (result === 'added') {
      setWord('');
      setUnknownWord(null);
    }
  };

  return (
    <div className="space-y-3">
      <form onSubmit={handleSubmit} className="flex gap-3">
        <input
          type="text"
          value={word}
          onChange={(e) => {
            setWord(e.target.value);
            setUnknownWord(null);
            clearError();
          }}
          placeholder={`Type a ${pair.learningLanguage} word to add…`}
          className="flex-1 bg-surface-light border border-surface-lighter rounded-lg px-4 py-3 text-text placeholder-text-dim focus:outline-none focus:border-primary transition-colors"
          disabled={loading}
        />
        <button
          type="submit"
          disabled={loading || !word.trim()}
          className="bg-primary hover:bg-primary-dark disabled:opacity-50 disabled:cursor-not-allowed text-white px-6 py-3 rounded-lg font-medium transition-colors cursor-pointer"
        >
          {loading ? 'Adding...' : 'Add Word'}
        </button>
      </form>

      {unknownWord && (
        <div
          role="alert"
          className="flex items-center justify-between gap-4 rounded-lg border border-warning/40 bg-warning/10 px-4 py-3"
        >
          <div>
            <p className="text-sm font-medium text-warning">
              “{unknownWord}” was not found in the offline English dictionary.
            </p>
            <p className="mt-0.5 text-xs text-text-muted">
              Check the spelling, or add it to your personal dictionary if it is a valid rare term.
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={() => setUnknownWord(null)}
              className="rounded-md px-3 py-1.5 text-sm text-text-muted hover:text-text cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleAddAnyway}
              disabled={loading}
              className="rounded-md bg-warning px-3 py-1.5 text-sm font-medium text-bg hover:brightness-110 disabled:opacity-50 cursor-pointer"
            >
              Add anyway
            </button>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
