import { useEffect, useMemo, useState } from 'react';
import { useWordStore } from '../../stores/wordStore';
import { PronunciationButton } from '../Pronunciation/PronunciationButton';
import { languageOption } from '../../lib/languages';
import { useLanguageStore } from '../../stores/languageStore';
import type { Word } from '../../lib/database';
import { getReviewCountdown } from '../../lib/srsAlgorithm';

const PAGE_SIZE = 10;

export function WordList() {
  const { words, fetchWords, updateWordMeanings, deleteWord, loading } = useWordStore();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [editingWordId, setEditingWordId] = useState<number | null>(null);
  const [definitionDraft, setDefinitionDraft] = useState('');
  const [translationDraft, setTranslationDraft] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const pair = useLanguageStore((state) => state.pair);
  const learningLanguage = languageOption(pair.learningLanguage);
  const translationLanguage = languageOption(pair.translationLanguage);

  useEffect(() => {
    fetchWords();
  }, [fetchWords]);

  useEffect(() => {
    const refreshCountdowns = () => setNow(Date.now());
    const timer = window.setInterval(refreshCountdowns, 1000);
    document.addEventListener('visibilitychange', refreshCountdowns);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshCountdowns);
    };
  }, []);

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

  const startEditing = (word: Word) => {
    setEditingWordId(word.id);
    setDefinitionDraft(word.definition ?? '');
    setTranslationDraft(word.translation ?? '');
    setEditError(null);
  };

  const cancelEditing = () => {
    if (savingEdit) return;
    setEditingWordId(null);
    setDefinitionDraft('');
    setTranslationDraft('');
    setEditError(null);
  };

  const saveMeanings = async (event: React.FormEvent) => {
    event.preventDefault();
    if (editingWordId === null || savingEdit) return;
    const definition = definitionDraft.trim();
    const translation = translationDraft.trim();
    if (!definition || !translation) {
      setEditError('Both meaning fields are required.');
      return;
    }

    setSavingEdit(true);
    setEditError(null);
    const saved = await updateWordMeanings(editingWordId, definition, translation);
    setSavingEdit(false);
    if (saved) {
      setEditingWordId(null);
      setDefinitionDraft('');
      setTranslationDraft('');
    } else {
      setEditError('The meanings could not be saved. Please try again.');
    }
  };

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
          {visibleWords.map((w) => {
            const countdown = getReviewCountdown(w.next_review, now);
            const exactReviewTime = countdown.reviewTimestamp === null
              ? undefined
              : new Date(countdown.reviewTimestamp).toLocaleString();
            const displayedStatus = w.mastery_status === 'learned' ? 'learned' : w.status;
            return (
              <div
              key={w.id}
              className="group flex items-start justify-between gap-4 rounded-lg bg-surface-light p-4 transition-colors hover:bg-surface-lighter"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-3">
                  <span className="text-text font-semibold text-lg">{w.word}</span>
                  <PronunciationButton word={w.word} />
                  {w.part_of_speech && (
                    <span className="text-xs bg-primary/20 text-primary-light px-2 py-0.5 rounded">
                      {w.part_of_speech}
                    </span>
                  )}
                  {displayedStatus && (
                    <span
                      className={`text-xs px-2 py-0.5 rounded ${
                        displayedStatus === 'new'
                          ? 'bg-blue-500/20 text-blue-400'
                          : displayedStatus === 'learning'
                          ? 'bg-warning/20 text-warning'
                          : 'bg-success/20 text-success'
                      }`}
                      title={w.learned_at ? `Learned ${new Date(w.learned_at).toLocaleString()}` : undefined}
                    >
                      {displayedStatus}
                    </span>
                  )}
                </div>

                {editingWordId === w.id ? (
                  <form onSubmit={saveMeanings} className="mt-4 space-y-4">
                    <label className="block">
                      <span className="mb-1.5 block text-xs font-medium text-text-muted">
                        {learningLanguage.flag} {pair.learningLanguage} definition
                      </span>
                      <textarea
                        value={definitionDraft}
                        onChange={(event) => {
                          setDefinitionDraft(event.target.value);
                          setEditError(null);
                        }}
                        rows={3}
                        disabled={savingEdit}
                        className="w-full resize-y rounded-lg border border-surface-lighter bg-bg/50 px-3 py-2 text-sm leading-relaxed text-text focus:border-primary focus:outline-none disabled:opacity-60"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1.5 block text-xs font-medium text-text-muted">
                        {translationLanguage.flag} {pair.translationLanguage} meaning
                      </span>
                      <textarea
                        value={translationDraft}
                        onChange={(event) => {
                          setTranslationDraft(event.target.value);
                          setEditError(null);
                        }}
                        rows={2}
                        disabled={savingEdit}
                        className="w-full resize-y rounded-lg border border-surface-lighter bg-bg/50 px-3 py-2 text-sm leading-relaxed text-text focus:border-primary focus:outline-none disabled:opacity-60"
                      />
                    </label>
                    {editError && (
                      <p role="alert" className="text-sm text-danger">{editError}</p>
                    )}
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={cancelEditing}
                        disabled={savingEdit}
                        className="rounded-lg px-4 py-2 text-sm text-text-muted hover:bg-surface hover:text-text disabled:opacity-50 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingEdit || !definitionDraft.trim() || !translationDraft.trim()}
                        className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                      >
                        {savingEdit ? 'Saving…' : 'Save meanings'}
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    {w.definition && (
                      <p className="text-text-muted text-sm mt-1">{w.definition}</p>
                    )}
                    {w.translation && (
                      <p className="text-text-dim text-sm mt-0.5">
                        {translationLanguage.flag} {w.translation}
                      </p>
                    )}
                    <div
                      className="mt-3 flex flex-wrap items-center gap-2"
                      aria-label="Mastery progress"
                    >
                      <span className="text-xs text-text-dim">Correct completions:</span>
                      <span className="rounded bg-surface px-2 py-1 text-xs text-text-muted">
                        Fill blank {w.fill_blank_completions}
                      </span>
                      <span className="rounded bg-surface px-2 py-1 text-xs text-text-muted">
                        Unscramble {w.unscramble_completions}
                      </span>
                      <span className="rounded bg-surface px-2 py-1 text-xs text-text-muted">
                        Listening {w.listening_completions}
                      </span>
                      <span className={`rounded px-2 py-1 text-xs ${
                        w.easy_ever
                          ? 'bg-success/15 text-success'
                          : 'bg-surface text-text-dim'
                      }`}>
                        Easy {w.easy_ever ? '✓' : 'not used'}
                      </span>
                    </div>
                    <div className="mt-2">
                      <time
                        dateTime={w.next_review}
                        title={exactReviewTime}
                        className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium ${
                          countdown.due
                            ? 'border-warning/40 bg-warning/15 text-warning'
                            : countdown.reviewTimestamp === null
                              ? 'border-surface-lighter bg-surface text-text-dim'
                              : 'border-primary/30 bg-primary/10 text-primary-light'
                        }`}
                      >
                        ⏱ {countdown.label}
                      </time>
                    </div>
                  </>
                )}
              </div>
              {editingWordId !== w.id && (
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => startEditing(w)}
                    className="rounded-md px-3 py-1.5 text-sm text-primary-light transition-colors hover:bg-primary/10 cursor-pointer"
                  >
                    Edit meanings
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteWord(w.id)}
                    className="rounded-md px-3 py-1.5 text-sm text-danger transition-colors hover:bg-danger/10 hover:text-red-400 cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              )}
              </div>
            );
          })}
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
