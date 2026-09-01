import { useEffect, useMemo, useState } from 'react';
import { getDeckWordIds, getExerciseWords, type ExerciseWord } from '../../lib/database';
import { useDeckStore } from '../../stores/deckStore';

const PAGE_SIZE = 25;

function WordGrid({
  words,
  selectedIds,
  onToggle,
}: {
  words: ExerciseWord[];
  selectedIds: Set<number>;
  onToggle: (wordId: number) => void;
}) {
  return (
    <div className="grid grid-cols-5 gap-3">
      {words.map((word) => {
        const selected = selectedIds.has(word.id);
        return (
          <button
            key={word.id}
            type="button"
            aria-pressed={selected}
            onClick={() => onToggle(word.id)}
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
          </button>
        );
      })}
    </div>
  );
}

function Pagination({
  page,
  pageCount,
  onChange,
}: {
  page: number;
  pageCount: number;
  onChange: (page: number) => void;
}) {
  return (
    <div className="flex items-center justify-between border-t border-surface-lighter pt-4">
      <button
        type="button"
        onClick={() => onChange(Math.max(0, page - 1))}
        disabled={page === 0}
        className="rounded-lg border border-surface-lighter px-4 py-2 text-sm text-text-muted hover:text-text disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
      >
        Previous
      </button>
      <label className="flex items-center gap-2 text-sm text-text-muted">
        <span>Page</span>
        <select
          value={page}
          onChange={(event) => onChange(Number(event.target.value))}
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
        onClick={() => onChange(Math.min(pageCount - 1, page + 1))}
        disabled={page >= pageCount - 1}
        className="rounded-lg border border-surface-lighter px-4 py-2 text-sm text-text-muted hover:text-text disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
      >
        Next
      </button>
    </div>
  );
}

export function DecksPage() {
  const {
    decks,
    loading,
    error,
    loadDecks,
    createDeck,
    renameDeck,
    saveDeckWords,
    deleteDeck,
    clearError,
  } = useDeckStore();
  const [words, setWords] = useState<ExerciseWord[]>([]);
  const [loadingWords, setLoadingWords] = useState(true);
  const [selectedDeckId, setSelectedDeckId] = useState<number | null>(null);
  const [editingName, setEditingName] = useState('');
  const [selectedWordIds, setSelectedWordIds] = useState<number[]>([]);
  const [creating, setCreating] = useState(false);
  const [page, setPage] = useState(0);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    void loadDecks();
    setLoadingWords(true);
    void getExerciseWords()
      .then(setWords)
      .finally(() => setLoadingWords(false));
  }, [loadDecks]);

  const selectedDeck = decks.find((deck) => deck.id === selectedDeckId) ?? null;
  const selectedIds = useMemo(() => new Set(selectedWordIds), [selectedWordIds]);
  const pageCount = Math.max(1, Math.ceil(words.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const visibleWords = words.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);

  async function chooseDeck(deckId: number) {
    const deck = decks.find((item) => item.id === deckId);
    if (!deck) return;
    setCreating(false);
    setSelectedDeckId(deckId);
    setEditingName(deck.name);
    setPage(0);
    setMessage(null);
    clearError();
    setSelectedWordIds(await getDeckWordIds(deckId));
  }

  function beginCreating() {
    setCreating(true);
    setSelectedDeckId(null);
    setEditingName('');
    setSelectedWordIds([]);
    setPage(0);
    setMessage(null);
    clearError();
  }

  function toggleWord(wordId: number) {
    setSelectedWordIds((current) => current.includes(wordId)
      ? current.filter((id) => id !== wordId)
      : [...current, wordId]);
    setMessage(null);
  }

  async function handleCreate() {
    if (selectedWordIds.length < 2 || !editingName.trim()) return;
    setSaving(true);
    setMessage(null);
    try {
      const deckId = await createDeck(editingName, selectedWordIds);
      setCreating(false);
      setSelectedDeckId(deckId);
      setMessage('Deck created.');
    } catch {
      // The store exposes a user-facing error above the editor.
    } finally {
      setSaving(false);
    }
  }

  async function handleRename() {
    if (!selectedDeck || !editingName.trim()) return;
    setSaving(true);
    setMessage(null);
    try {
      await renameDeck(selectedDeck.id, editingName);
      setMessage('Deck name saved.');
    } catch {
      // The store exposes a user-facing error above the editor.
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveWords() {
    if (!selectedDeck) return;
    setSaving(true);
    setMessage(null);
    try {
      await saveDeckWords(selectedDeck.id, selectedWordIds);
      setMessage(selectedWordIds.length < 2
        ? 'Deck saved. Add at least two words before using it for an exercise.'
        : 'Deck words saved.');
    } catch {
      // The store exposes a user-facing error above the editor.
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!selectedDeck) return;
    if (!window.confirm(`Delete “${selectedDeck.name}”? This cannot be undone.`)) return;
    setSaving(true);
    try {
      await deleteDeck(selectedDeck.id);
      setSelectedDeckId(null);
      setSelectedWordIds([]);
      setEditingName('');
      setMessage('Deck deleted.');
    } catch {
      // The store exposes a user-facing error above the editor.
    } finally {
      setSaving(false);
    }
  }

  const showEditor = creating || selectedDeck;

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex items-start justify-between gap-6">
        <div>
          <h2 className="text-2xl font-bold mb-1">Decks</h2>
          <p className="text-text-dim text-sm">
            Group vocabulary into reusable sets for focused exercises.
          </p>
        </div>
        <button
          type="button"
          onClick={beginCreating}
          className="rounded-lg bg-primary px-5 py-2.5 font-medium text-white hover:bg-primary-dark cursor-pointer"
        >
          Create deck
        </button>
      </div>

      {message && (
        <p role="status" className="rounded-lg border border-success/30 bg-success/10 px-4 py-3 text-sm text-success">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-text-muted">Your decks</h3>
          <span className="text-xs text-text-dim">{decks.length} total</span>
        </div>
        {loading && decks.length === 0 ? (
          <div className="rounded-xl border border-surface-lighter bg-surface py-10 text-center text-text-dim">
            Loading decks…
          </div>
        ) : decks.length === 0 ? (
          <div className="rounded-xl border border-dashed border-surface-lighter py-10 text-center text-text-dim">
            No decks for this language pair yet. Select Create deck to make one.
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-3">
            {decks.map((deck) => {
              const active = deck.id === selectedDeckId;
              return (
                <button
                  key={deck.id}
                  type="button"
                  onClick={() => void chooseDeck(deck.id)}
                  className={`rounded-xl border p-4 text-left transition-all cursor-pointer ${
                    active
                      ? 'border-primary bg-primary/15 ring-2 ring-primary/30'
                      : 'border-surface-lighter bg-surface hover:border-primary hover:bg-surface-light'
                  }`}
                >
                  <span className="block truncate font-semibold text-text">{deck.name}</span>
                  <span className={`mt-2 inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                    deck.word_count >= 2
                      ? 'bg-success/15 text-success'
                      : 'bg-warning/15 text-warning'
                  }`}>
                    {deck.word_count} {deck.word_count === 1 ? 'word' : 'words'}
                  </span>
                  <span className="mt-3 block text-xs text-text-dim">
                    {deck.learning_language} → {deck.translation_language}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {showEditor && (
        <section className="rounded-xl border border-surface-lighter bg-surface p-5 space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <label className="min-w-72 flex-1 space-y-2">
              <span className="block text-sm font-medium text-text-muted">Deck name</span>
              <input
                value={editingName}
                maxLength={60}
                onChange={(event) => {
                  setEditingName(event.target.value);
                  setMessage(null);
                }}
                placeholder="For example: Travel essentials"
                className="w-full rounded-lg border border-surface-lighter bg-surface-light px-4 py-2.5 text-text outline-none focus:border-primary"
              />
            </label>
            {creating ? (
              <button
                type="button"
                onClick={() => void handleCreate()}
                disabled={saving || !editingName.trim() || selectedWordIds.length < 2}
                className="rounded-lg bg-success px-5 py-2.5 font-medium text-white hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                {saving ? 'Creating…' : 'Create deck'}
              </button>
            ) : (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void handleRename()}
                  disabled={saving || !editingName.trim() || editingName.trim() === selectedDeck?.name}
                  className="rounded-lg border border-primary px-4 py-2.5 text-sm font-medium text-primary hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                >
                  Save name
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete()}
                  disabled={saving}
                  className="rounded-lg border border-danger/50 px-4 py-2.5 text-sm font-medium text-danger hover:bg-danger/10 disabled:opacity-40 cursor-pointer"
                >
                  Delete
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-surface-lighter pt-5">
            <div>
              <h3 className="font-semibold text-text">Choose words</h3>
              <p className="mt-1 text-xs text-text-dim">
                {creating
                  ? 'A new deck needs at least two words.'
                  : 'Click any word to add it to or remove it from this deck.'}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className={`text-sm font-medium ${selectedWordIds.length >= 2 ? 'text-success' : 'text-warning'}`}>
                {selectedWordIds.length} selected
              </span>
              {!creating && (
                <button
                  type="button"
                  onClick={() => void handleSaveWords()}
                  disabled={saving}
                  className="rounded-lg bg-primary px-5 py-2.5 font-medium text-white hover:bg-primary-dark disabled:opacity-40 cursor-pointer"
                >
                  {saving ? 'Saving…' : 'Save words'}
                </button>
              )}
            </div>
          </div>

          {loadingWords ? (
            <div className="py-12 text-center text-text-dim">Loading vocabulary…</div>
          ) : words.length === 0 ? (
            <div className="rounded-xl border border-dashed border-surface-lighter py-12 text-center text-text-dim">
              Add vocabulary for this language pair before creating a deck.
            </div>
          ) : (
            <>
              <WordGrid words={visibleWords} selectedIds={selectedIds} onToggle={toggleWord} />
              <Pagination page={currentPage} pageCount={pageCount} onChange={setPage} />
            </>
          )}
        </section>
      )}
    </div>
  );
}
