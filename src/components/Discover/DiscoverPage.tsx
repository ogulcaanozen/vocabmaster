import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getCachedDiscoveryContent,
  getSetting,
  saveCachedDiscoveryContent,
  type CachedDiscoveryContent,
} from '../../lib/database';
import {
  discoveryEntriesForPair,
  getDiscoveryHistory,
  getDiscoveryLevels,
  recordDiscoveryShown,
  updateDiscoveryLevels,
  type DiscoveryEntry,
} from '../../lib/discovery';
import {
  DEFAULT_DISCOVERY_LEVELS,
  DISCOVERY_LEVELS,
  type DiscoveryLevel,
} from '../../lib/discoveryLevels';
import { selectDiscoveryWord } from '../../lib/discoverySelection';
import {
  languageOption,
  normalizeVocabularyTerm,
  sameLanguagePair,
  type LanguagePair,
} from '../../lib/languages';
import { generateDiscoveryContentWithRetry } from '../../lib/learningContent';
import { useLanguageStore } from '../../stores/languageStore';
import { useWordStore } from '../../stores/wordStore';
import { InteractiveSentence } from '../Learning/InteractiveSentence';
import { PronunciationButton } from '../Pronunciation/PronunciationButton';

const DEFAULT_MODEL = 'llama3.1:8b-instruct-q4_K_M';

interface DiscoveryCard {
  entry: DiscoveryEntry;
  content: CachedDiscoveryContent;
  shownCount: number;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function DiscoverPage() {
  const learningLanguage = useLanguageStore((state) => state.pair.learningLanguage);
  const translationLanguage = useLanguageStore((state) => state.pair.translationLanguage);
  const words = useWordStore((state) => state.words);
  const addWord = useWordStore((state) => state.addWord);
  const [card, setCard] = useState<DiscoveryCard | null>(null);
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState(false);
  const [savingLevels, setSavingLevels] = useState(false);
  const [exhausted, setExhausted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enabledLevels, setEnabledLevels] = useState<DiscoveryLevel[]>([
    ...DEFAULT_DISCOVERY_LEVELS,
  ]);
  const requestId = useRef(0);
  const pair: LanguagePair = { learningLanguage, translationLanguage };
  const translationOption = languageOption(translationLanguage);

  const loadNext = useCallback(async () => {
    const activePair: LanguagePair = { learningLanguage, translationLanguage };
    const currentRequest = ++requestId.current;
    setLoading(true);
    setAdding(false);
    setExhausted(false);
    setError(null);

    try {
      const levels = await getDiscoveryLevels();
      if (currentRequest !== requestId.current) return;
      setEnabledLevels(levels);
      const entries = discoveryEntriesForPair(activePair, levels);
      if (entries.length === 0) {
        setCard(null);
        return;
      }

      const currentWords = useWordStore.getState().words;
      const savedWords = new Set(currentWords.map((item) =>
        normalizeVocabularyTerm(item.word, activePair.learningLanguage)));
      const history = await getDiscoveryHistory(activePair);
      const selectedWord = selectDiscoveryWord(
        entries.map(({ word }) => word),
        history,
        savedWords,
      );
      if (!selectedWord) {
        setCard(null);
        setExhausted(true);
        return;
      }
      const selectedEntry = entries.find(({ word }) => word === selectedWord);
      if (!selectedEntry) throw new Error('The selected discovery entry could not be found.');

      let content = await getCachedDiscoveryContent(selectedWord, activePair);
      if (!content) {
        const model = await getSetting('ollama_model');
        content = await generateDiscoveryContentWithRetry(
          model ?? DEFAULT_MODEL,
          selectedEntry,
          activePair,
        );
        await saveCachedDiscoveryContent(selectedWord, content, activePair);
      }

      if (
        currentRequest !== requestId.current
        || !sameLanguagePair(activePair, useLanguageStore.getState().pair)
      ) return;

      const historyEntry = await recordDiscoveryShown(selectedWord, activePair);
      if (currentRequest !== requestId.current) return;
      setCard({ entry: selectedEntry, content, shownCount: historyEntry.shownCount });
    } catch (loadError) {
      if (currentRequest !== requestId.current) return;
      setError(`Could not prepare a discovery word. ${errorMessage(loadError)} Please try again.`);
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  }, [learningLanguage, translationLanguage]);

  useEffect(() => {
    setCard(null);
    void loadNext();
    return () => {
      requestId.current += 1;
    };
  }, [loadNext]);

  const isSaved = useMemo(() => {
    if (!card) return false;
    const normalizedCardWord = normalizeVocabularyTerm(card.entry.word, learningLanguage);
    return words.some((item) =>
      normalizeVocabularyTerm(item.word, learningLanguage) === normalizedCardWord);
  }, [card, learningLanguage, words]);

  const handleAdd = async () => {
    if (!card || adding || isSaved) return;
    setAdding(true);
    setError(null);
    const result = await addWord(card.entry.word, {
      allowUnknown: true,
      languagePair: pair,
      learningContent: card.content,
    });
    if (result !== 'added') {
      setError(useWordStore.getState().error ?? 'The word could not be added to your learning list.');
    }
    setAdding(false);
  };

  const handleToggleLevel = async (level: DiscoveryLevel) => {
    const selected = enabledLevels.includes(level);
    if (selected && enabledLevels.length === 1) return;
    const next = DISCOVERY_LEVELS.filter((item) => (
      item === level ? !selected : enabledLevels.includes(item)
    ));
    const previous = enabledLevels;
    setEnabledLevels(next);
    setSavingLevels(true);
    setError(null);
    try {
      await updateDiscoveryLevels(next);
      await loadNext();
    } catch (saveError) {
      setEnabledLevels(previous);
      setError(`Could not save the Discover levels. ${errorMessage(saveError)}`);
    } finally {
      setSavingLevels(false);
    }
  };

  if (learningLanguage !== 'English') {
    return (
      <div className="mx-auto max-w-3xl space-y-6 p-8">
        <div>
          <h2 className="text-2xl font-bold">Discover</h2>
          <p className="mt-1 text-sm text-text-dim">Meet useful words beyond beginner vocabulary.</p>
        </div>
        <div className="rounded-xl border border-surface-lighter bg-surface p-10 text-center">
          <h3 className="text-lg font-semibold">Turkish discovery words are coming later</h3>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-text-muted">
            The curated discovery list currently covers English. Change your learning language to
            English in Settings to use this section.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-8">
      <div className="flex items-start justify-between gap-5">
        <div>
          <h2 className="text-2xl font-bold">Discover</h2>
          <p className="mt-1 text-sm text-text-dim">
            Explore useful English words beyond beginner vocabulary.
          </p>
        </div>
        {card && (
          <span className="rounded-full border border-surface-lighter bg-surface px-3 py-1 text-xs text-text-dim">
            {card.shownCount === 1 ? 'First appearance' : `Shown ${card.shownCount} times`}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2" aria-label="Discover vocabulary levels">
        <span className="mr-1 text-xs font-medium uppercase tracking-wider text-text-dim">Levels</span>
        {DISCOVERY_LEVELS.map((level) => {
          const selected = enabledLevels.includes(level);
          return (
            <button
              key={level}
              type="button"
              aria-pressed={selected}
              onClick={() => void handleToggleLevel(level)}
              disabled={loading || savingLevels || (selected && enabledLevels.length === 1)}
              className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                selected
                  ? 'border-success bg-success/15 text-success'
                  : 'border-surface-lighter bg-surface text-text-dim hover:border-primary/50 hover:text-text'
              } disabled:cursor-not-allowed disabled:opacity-60`}
            >
              {selected ? '✓ ' : ''}{level}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-lg border border-danger/50 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </div>
      )}

      {!card && loading ? (
        <div className="rounded-xl border border-surface-lighter bg-surface p-14 text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-surface-lighter border-t-primary" />
          <p className="mt-4 font-medium">Preparing a discovery word…</p>
          <p className="mt-1 text-sm text-text-dim">Creating its meaning and example sentences locally.</p>
        </div>
      ) : exhausted ? (
        <div className="rounded-xl border border-surface-lighter bg-surface p-10 text-center">
          <h3 className="text-lg font-semibold">You saved the entire discovery collection</h3>
          <p className="mt-2 text-sm text-text-muted">Every available discovery word is already in your learning list.</p>
        </div>
      ) : card ? (
        <div className={`overflow-hidden rounded-xl border border-surface-lighter bg-surface transition-opacity ${loading ? 'opacity-60' : ''}`}>
          <div className="p-7 sm:p-9">
            <div className="flex items-start justify-between gap-5">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-text-dim">Word to discover</p>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <h3 className="text-4xl font-bold text-primary-light">{card.entry.word}</h3>
                  <span
                    title={card.entry.source === 'profile'
                      ? 'Directly annotated learner-profile level'
                      : 'Estimated level from a curated advanced-vocabulary source'}
                    className="rounded bg-success/15 px-2 py-0.5 text-xs font-medium text-success"
                  >
                    {card.entry.source === 'profile' ? card.entry.level : `~${card.entry.level}`}
                  </span>
                  {card.entry.source === 'academic' && (
                    <span className="rounded bg-warning/15 px-2 py-0.5 text-xs font-medium text-warning">
                      Academic
                    </span>
                  )}
                  {card.entry.source === 'elevated' && (
                    <span className="rounded bg-warning/15 px-2 py-0.5 text-xs font-medium text-warning">
                      Curated
                    </span>
                  )}
                  {card.content.part_of_speech && (
                    <span className="rounded bg-primary/20 px-2 py-0.5 text-xs text-primary-light">
                      {card.content.part_of_speech}
                    </span>
                  )}
                </div>
              </div>
              <PronunciationButton word={card.entry.word} className="h-10 w-10" />
            </div>

            <div className="mt-8 grid gap-6 sm:grid-cols-2">
              <div>
                <p className="mb-1 text-xs uppercase tracking-wider text-text-dim">Meaning</p>
                <p className="leading-relaxed text-text">{card.content.definition}</p>
              </div>
              <div>
                <p className="mb-1 text-xs uppercase tracking-wider text-text-dim">Translation</p>
                <p className="text-lg text-text">{translationOption.flag} {card.content.translation}</p>
              </div>
            </div>

            <div className="mt-8">
              <p className="mb-3 text-xs uppercase tracking-wider text-text-dim">Example sentences</p>
              <ul className="space-y-3">
                {card.content.sentences.map((sentence) => (
                  <li key={sentence} className="border-l-2 border-primary/40 pl-4 text-sm leading-relaxed text-text-muted">
                    <InteractiveSentence sentence={sentence} highlightTerm={card.entry.word} />
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="flex flex-col-reverse gap-3 border-t border-surface-lighter bg-surface-light/30 p-5 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => void handleAdd()}
              disabled={adding || isSaved || loading}
              className={`rounded-lg px-5 py-2.5 text-sm font-semibold transition-colors ${
                isSaved
                  ? 'cursor-default bg-success/20 text-success'
                  : 'cursor-pointer bg-success text-white hover:bg-green-600 disabled:cursor-wait disabled:opacity-60'
              }`}
            >
              {isSaved ? '✓ Added to learning words' : adding ? 'Adding…' : '+ Add to learning words'}
            </button>
            <button
              type="button"
              onClick={() => void loadNext()}
              disabled={loading || adding}
              className="cursor-pointer rounded-lg bg-primary px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary-dark disabled:cursor-wait disabled:opacity-60"
            >
              {loading ? 'Preparing…' : 'Next word →'}
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-surface-lighter bg-surface p-10 text-center">
          <p className="text-text-muted">No word is ready yet.</p>
          <button
            type="button"
            onClick={() => void loadNext()}
            className="mt-4 cursor-pointer rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-dark"
          >
            Try again
          </button>
        </div>
      )}

      <p className="text-center text-xs text-text-dim">
        Showing {enabledLevels.join(' + ')} vocabulary from licensed learner profiles and curated
        advanced supplements. A ~ marks an estimated level. Frequently shown words remain possible,
        but become less likely until the rest catch up. Change levels here or in Settings.
      </p>
    </div>
  );
}
