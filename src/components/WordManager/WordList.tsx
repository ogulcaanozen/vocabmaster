import { useEffect, useMemo, useState } from 'react';
import { useWordStore } from '../../stores/wordStore';
import { PronunciationButton } from '../Pronunciation/PronunciationButton';
import { languageOption } from '../../lib/languages';
import { useLanguageStore } from '../../stores/languageStore';

const PAGE_SIZE = 10;

export function WordList() {
  const { words, fetchWords, deleteWord, loading } = useWordStore();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const pair = useLanguageStore((state) => state.pair);
  const translationLanguage = languageOption(pair.translationLanguage);

  useEffect(() => {
    fetchWords();
  }, [fetchWords]);

  const filtered = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return words;
    return words.filter((word) =>
      [word.word, word.translation, word.definition]
        .some((value) => value?.toLocaleLowerCase().includes(query)),
    );
  }, [search, words]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const visibleWords = filtered.slice(
    currentPage * PAGE_SIZE,
    (currentPage + 1) * PAGE_SIZE,
  );
  const firstVisibleNumber = currentPage * PAGE_SIZE + 1;
  const lastVisibleNumber = Math.min((currentPage + 1) * PAGE_SIZE, filtered.length);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-text-muted text-sm font-medium">
          {words.length} word{words.length !== 1 ? 's' : ''} in your vocabulary
        </h3>
        <input
          type="search"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(0);
          }}
          placeholder="Search..."
          className="bg-surface-light border border-surface-lighter rounded-lg px-3 py-2 text-sm text-text placeholder-text-dim focus:outline-none focus:border-primary w-48"
        />
      </div>

      {loading && words.length === 0 ? (
        <div className="text-center py-12 text-text-dim">Loading...</div>
      ) : visibleWords.length === 0 ? (
        <div className="text-center py-12 text-text-dim">
          {words.length === 0
            ? 'No words yet. Add your first word above!'
            : 'No words match your search.'}
        </div>
      ) : (
        <div className="space-y-2">
          {visibleWords.map((w) => (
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

      {filtered.length > 0 && (
        <nav
          aria-label="Vocabulary pages"
          className="flex flex-wrap items-center justify-between gap-3 border-t border-surface-lighter pt-4"
        >
          <button
            type="button"
            onClick={() => setPage(Math.max(0, currentPage - 1))}
            disabled={currentPage === 0}
            className="rounded-lg border border-surface-lighter px-4 py-2 text-sm text-text-muted transition-colors hover:bg-surface-light hover:text-text disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
          >
            Previous
          </button>
          <div className="text-center text-sm text-text-muted">
            <p>Page {currentPage + 1} of {pageCount}</p>
            <p className="mt-0.5 text-xs text-text-dim">
              Showing {firstVisibleNumber}–{lastVisibleNumber} of {filtered.length}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPage(Math.min(pageCount - 1, currentPage + 1))}
            disabled={currentPage >= pageCount - 1}
            className="rounded-lg border border-surface-lighter px-4 py-2 text-sm text-text-muted transition-colors hover:bg-surface-light hover:text-text disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
          >
            Next
          </button>
        </nav>
      )}
    </div>
  );
}
