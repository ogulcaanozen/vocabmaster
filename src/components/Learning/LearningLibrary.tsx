import { useEffect, useMemo, useState } from 'react';
import { getExerciseWords, type ExerciseWord } from '../../lib/database';
import { usePronunciationStore } from '../../stores/pronunciationStore';
import { PronunciationButton } from '../Pronunciation/PronunciationButton';
import { InteractiveSentence } from './InteractiveSentence';

const PAGE_SIZE = 10;

interface LearningLibraryProps {
  onBack: () => void;
}

export function LearningLibrary({ onBack }: LearningLibraryProps) {
  const [words, setWords] = useState<ExerciseWord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const stopPronunciation = usePronunciationStore((state) => state.stop);

  useEffect(() => {
    let active = true;
    void getExerciseWords()
      .then((items) => {
        if (active) setWords(items);
      })
      .catch((loadError) => {
        if (active) setError(String(loadError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      stopPronunciation();
    };
  }, [stopPronunciation]);

  const filteredWords = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return words;
    return words.filter((item) =>
      [item.word, item.translation, item.definition]
        .some((value) => value?.toLowerCase().includes(query)),
    );
  }, [search, words]);
  const pageCount = Math.max(1, Math.ceil(filteredWords.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const visibleWords = filteredWords.slice(
    currentPage * PAGE_SIZE,
    (currentPage + 1) * PAGE_SIZE,
  );

  return (
    <div className="p-8 max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold mb-1">All Learning Words</h2>
          <p className="text-text-dim text-sm">
            Browse without changing any card's review schedule.
          </p>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="rounded-lg border border-surface-lighter px-4 py-2 text-sm text-text-muted hover:bg-surface-light hover:text-text cursor-pointer"
        >
          Back to Learn
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-text-muted">
          {filteredWords.length} word{filteredWords.length === 1 ? '' : 's'}
        </p>
        <input
          type="search"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(0);
          }}
          placeholder="Search words or meanings…"
          className="w-64 rounded-lg border border-surface-lighter bg-surface-light px-3 py-2 text-sm text-text placeholder-text-dim focus:border-primary focus:outline-none"
        />
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          Could not load your words: {error}
        </p>
      )}

      {loading ? (
        <div className="py-16 text-center text-text-dim">Loading your words…</div>
      ) : visibleWords.length === 0 ? (
        <div className="rounded-xl border border-dashed border-surface-lighter py-16 text-center text-text-dim">
          {words.length === 0 ? 'No words have been added yet.' : 'No words match your search.'}
        </div>
      ) : (
        <div className="space-y-3">
          {visibleWords.map((item) => (
            <article key={item.id} className="rounded-xl border border-surface-lighter bg-surface p-5">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-xl font-bold text-primary-light">{item.word}</h3>
                    <PronunciationButton word={item.word} />
                    {item.part_of_speech && (
                      <span className="rounded bg-primary/20 px-2 py-0.5 text-xs text-primary-light">
                        {item.part_of_speech}
                      </span>
                    )}
                  </div>
                  {item.translation && (
                    <p className="mt-2 text-lg text-text">{item.translation}</p>
                  )}
                  {item.definition && (
                    <p className="mt-1 text-sm leading-relaxed text-text-muted">{item.definition}</p>
                  )}
                </div>
              </div>

              <div className="mt-4 border-t border-surface-lighter pt-4">
                <p className="mb-1 text-xs uppercase tracking-wider text-text-dim">Example sentence</p>
                {item.example_sentence ? (
                  <p className="leading-relaxed text-text-muted">
                    <InteractiveSentence sentence={item.example_sentence} highlightTerm={item.word} />
                  </p>
                ) : (
                  <p className="text-sm italic text-text-dim">No example sentence is available yet.</p>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {filteredWords.length > PAGE_SIZE && (
        <div className="flex items-center justify-between border-t border-surface-lighter pt-4">
          <button
            type="button"
            onClick={() => setPage((value) => Math.max(0, value - 1))}
            disabled={currentPage === 0}
            className="rounded-lg border border-surface-lighter px-4 py-2 text-sm text-text-muted hover:text-text disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
          >
            Previous
          </button>
          <span className="text-sm text-text-muted">Page {currentPage + 1} of {pageCount}</span>
          <button
            type="button"
            onClick={() => setPage((value) => Math.min(pageCount - 1, value + 1))}
            disabled={currentPage >= pageCount - 1}
            className="rounded-lg border border-surface-lighter px-4 py-2 text-sm text-text-muted hover:text-text disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
