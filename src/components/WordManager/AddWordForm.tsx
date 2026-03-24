import { useState } from 'react';
import { useWordStore } from '../../stores/wordStore';

export function AddWordForm() {
  const [word, setWord] = useState('');
  const { addWord, loading } = useWordStore();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = word.trim().toLowerCase();
    if (!trimmed) return;

    await addWord(trimmed);
    setWord('');
  };

  return (
    <form onSubmit={handleSubmit} className="flex gap-3">
      <input
        type="text"
        value={word}
        onChange={(e) => setWord(e.target.value)}
        placeholder="Type a word to add..."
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
  );
}
