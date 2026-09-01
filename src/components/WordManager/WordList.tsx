import { useEffect, useState } from 'react';
import { useWordStore } from '../../stores/wordStore';
import { PronunciationButton } from '../Pronunciation/PronunciationButton';
import { languageOption } from '../../lib/languages';
import { useLanguageStore } from '../../stores/languageStore';

export function WordList() {
  const { words, fetchWords, deleteWord, loading } = useWordStore();
  const [search, setSearch] = useState('');
  const pair = useLanguageStore((state) => state.pair);
  const translationLanguage = languageOption(pair.translationLanguage);

  useEffect(() => {
    fetchWords();
  }, [fetchWords]);

  const filtered = words.filter((w) =>
    w.word.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-text-muted text-sm font-medium">
          {words.length} word{words.length !== 1 ? 's' : ''} in your vocabulary
        </h3>
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search..."
          className="bg-surface-light border border-surface-lighter rounded-lg px-3 py-2 text-sm text-text placeholder-text-dim focus:outline-none focus:border-primary w-48"
        />
      </div>

      {loading && words.length === 0 ? (
        <div className="text-center py-12 text-text-dim">Loading...</div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-12 text-text-dim">
          {words.length === 0
            ? 'No words yet. Add your first word above!'
            : 'No words match your search.'}
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((w) => (
            <div
              key={w.id}
              className="bg-surface-light rounded-lg p-4 flex items-center justify-between group hover:bg-surface-lighter transition-colors"
            >
              <div className="flex-1">
                <div className="flex items-center gap-3">
                  <span className="text-text font-semibold text-lg">{w.word}</span>
                  <PronunciationButton word={w.word} />
                  {w.part_of_speech && (
                    <span className="text-xs bg-primary/20 text-primary-light px-2 py-0.5 rounded">
                      {w.part_of_speech}
                    </span>
                  )}
                  {w.status && (
                    <span
                      className={`text-xs px-2 py-0.5 rounded ${
                        w.status === 'new'
                          ? 'bg-blue-500/20 text-blue-400'
                          : w.status === 'learning'
                          ? 'bg-warning/20 text-warning'
                          : 'bg-success/20 text-success'
                      }`}
                    >
                      {w.status}
                    </span>
                  )}
                </div>
                {w.definition && (
                  <p className="text-text-muted text-sm mt-1">{w.definition}</p>
                )}
                {w.translation && (
                  <p className="text-text-dim text-sm mt-0.5">
                    {translationLanguage.flag} {w.translation}
                  </p>
                )}
              </div>
              <button
                onClick={() => deleteWord(w.id)}
                className="opacity-0 group-hover:opacity-100 text-danger hover:text-red-400 transition-all text-sm px-3 py-1 cursor-pointer"
              >
                Delete
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
