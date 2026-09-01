import { useEffect, useMemo, useRef, useState } from 'react';
import { getSetting } from '../../lib/database';
import { normalizeVocabularyTerm, type LanguagePair } from '../../lib/languages';
import { areVocabularyTermVariants, findVocabularyTermMatches } from '../../lib/vocabularyTermMatching';
import { generateDefinitionWithRetry } from '../../lib/learningContent';
import type { WordInfo } from '../../lib/tauriCommands';
import { useWordStore } from '../../stores/wordStore';
import { useLanguageStore } from '../../stores/languageStore';

const DEFAULT_MODEL = 'llama3.1:8b-instruct-q4_K_M';
const WORD_PATTERN_SOURCE = String.raw`\p{L}+(?:['’-]\p{L}+)*`;
const WORD_SPLIT_PATTERN = new RegExp(`(${WORD_PATTERN_SOURCE})`, 'gu');
const WORD_ONLY_PATTERN = new RegExp(`^${WORD_PATTERN_SOURCE}$`, 'u');
const meaningCache = new Map<string, Promise<WordInfo>>();

interface InteractiveSentenceProps {
  sentence: string;
  highlightTerm?: string;
}

interface SentenceSection {
  text: string;
  highlighted: boolean;
}

function sentenceSections(
  sentence: string,
  highlightTerm: string | undefined,
  languagePair: LanguagePair,
): SentenceSection[] {
  if (!highlightTerm?.trim()) return [{ text: sentence, highlighted: false }];
  const matches = findVocabularyTermMatches(sentence, highlightTerm, languagePair.learningLanguage);
  if (matches.length === 0) return [{ text: sentence, highlighted: false }];

  const sections: SentenceSection[] = [];
  let cursor = 0;
  for (const match of matches) {
    if (match.start > cursor) {
      sections.push({ text: sentence.slice(cursor, match.start), highlighted: false });
    }
    sections.push({ text: sentence.slice(match.start, match.end), highlighted: true });
    cursor = match.end;
  }
  if (cursor < sentence.length) {
    sections.push({ text: sentence.slice(cursor), highlighted: false });
  }
  return sections;
}

async function lookupMeaning(word: string, languagePair: LanguagePair): Promise<WordInfo> {
  const cacheKey = `${languagePair.learningLanguage}:${languagePair.translationLanguage}:${word}`;
  const cached = meaningCache.get(cacheKey);
  if (cached) return await cached;

  const request = getSetting('ollama_model').then((model) =>
    generateDefinitionWithRetry(
      model ?? DEFAULT_MODEL,
      word,
      languagePair,
    ),
  );
  meaningCache.set(cacheKey, request);
  request.catch(() => meaningCache.delete(cacheKey));
  return await request;
}

function InteractiveWord({ text, highlighted }: { text: string; highlighted: boolean }) {
  const languagePair = useLanguageStore((state) => state.pair);
  const normalizedWord = normalizeVocabularyTerm(text, languagePair.learningLanguage);
  const words = useWordStore((state) => state.words);
  const addWord = useWordStore((state) => state.addWord);
  const storeError = useWordStore((state) => state.error);
  const savedWord = useMemo(
    () => words.find((word) => areVocabularyTermVariants(
      word.word,
      normalizedWord,
      languagePair.learningLanguage,
    )),
    [languagePair.learningLanguage, normalizedWord, words],
  );
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [meaning, setMeaning] = useState<WordInfo | null>(null);
  const [meaningError, setMeaningError] = useState(false);
  const [addStatus, setAddStatus] = useState<'idle' | 'adding' | 'confirm' | 'added' | 'failed'>('idle');
  const openTimer = useRef<number | null>(null);
  const closeTimer = useRef<number | null>(null);
  const confirmedUnknown = useRef(false);

  const clearOpenTimer = () => {
    if (openTimer.current !== null) window.clearTimeout(openTimer.current);
    openTimer.current = null;
  };

  const clearCloseTimer = () => {
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    closeTimer.current = null;
  };

  useEffect(() => () => {
    if (openTimer.current !== null) window.clearTimeout(openTimer.current);
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
  }, []);

  const loadMeaning = async () => {
    if (meaning || loading) return;
    if (savedWord && (savedWord.definition || savedWord.translation)) {
      setMeaning({
        definition: savedWord.definition ?? '',
        translation: savedWord.translation ?? '',
        part_of_speech: savedWord.part_of_speech ?? '',
      });
      return;
    }

    setLoading(true);
    setMeaningError(false);
    try {
      setMeaning(await lookupMeaning(normalizedWord, languagePair));
    } catch {
      setMeaningError(true);
    } finally {
      setLoading(false);
    }
  };

  const openTooltip = () => {
    clearCloseTimer();
    if (open) return;
    clearOpenTimer();
    openTimer.current = window.setTimeout(() => {
      openTimer.current = null;
      setOpen(true);
      void loadMeaning();
    }, 250);
  };

  const keepTooltipOpen = () => {
    clearOpenTimer();
    clearCloseTimer();
  };

  const scheduleTooltipClose = () => {
    clearOpenTimer();
    clearCloseTimer();
    closeTimer.current = window.setTimeout(() => {
      closeTimer.current = null;
      setOpen(false);
    }, 300);
  };

  const closeTooltipImmediately = () => {
    clearOpenTimer();
    clearCloseTimer();
    setOpen(false);
  };

  const handleAdd = async () => {
    if (savedWord || addStatus === 'added' || addStatus === 'adding') return;
    setAddStatus('adding');
    const allowUnknown = addStatus === 'confirm' || confirmedUnknown.current;
    if (allowUnknown) confirmedUnknown.current = true;
    const result = await addWord(normalizedWord, {
      allowUnknown,
      translation: meaning?.translation || undefined,
      languagePair,
    });
    if (result === 'needs_confirmation') setAddStatus('confirm');
    else if (result === 'added') setAddStatus('added');
    else setAddStatus('failed');
  };

  const isSaved = Boolean(savedWord) || addStatus === 'added';
  const addLabel = isSaved
    ? 'Saved'
    : addStatus === 'adding'
      ? 'Adding…'
      : addStatus === 'confirm'
        ? 'Add anyway'
        : addStatus === 'failed'
          ? 'Retry add'
          : '+ Add';

  return (
    <span
      className="relative inline-block"
      onMouseEnter={openTooltip}
      onMouseLeave={scheduleTooltipClose}
      onFocus={() => {
        keepTooltipOpen();
        setOpen(true);
        void loadMeaning();
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) closeTooltipImmediately();
      }}
      tabIndex={0}
    >
      <span
        className={`rounded-sm px-0.5 cursor-help transition-colors hover:bg-primary/15 ${
          highlighted
            ? 'font-bold text-primary-light underline decoration-primary/40'
            : 'decoration-text-dim/50 hover:text-primary-light hover:underline'
        }`}
      >
        {text}
      </span>
      {open && (
        <span
          className="absolute bottom-full left-1/2 z-50 mb-2 block w-72 -translate-x-1/2 rounded-lg border border-surface-lighter bg-surface p-3 text-left text-sm shadow-2xl"
          onMouseEnter={keepTooltipOpen}
          onMouseLeave={scheduleTooltipClose}
        >
          <span className="flex items-start justify-between gap-3">
            <span>
              <span className="block font-semibold text-text">{normalizedWord}</span>
              {meaning?.part_of_speech && (
                <span className="mt-0.5 block text-[11px] text-primary-light">{meaning.part_of_speech}</span>
              )}
            </span>
            <button
              type="button"
              onClick={handleAdd}
              disabled={isSaved || addStatus === 'adding'}
              className="shrink-0 rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-white hover:bg-primary-dark disabled:cursor-default disabled:bg-success/20 disabled:text-success cursor-pointer"
            >
              {addLabel}
            </button>
          </span>
          {loading ? (
            <span className="mt-2 block text-xs italic text-text-dim">Looking up meaning…</span>
          ) : meaning ? (
            <span className="mt-2 block space-y-1.5">
              {meaning.definition && <span className="block text-xs leading-relaxed text-text-muted">{meaning.definition}</span>}
              {meaning.translation && <span className="block text-xs font-medium text-text">{meaning.translation}</span>}
            </span>
          ) : meaningError ? (
            <span className="mt-2 block text-xs text-warning">Meaning is temporarily unavailable.</span>
          ) : null}
          {addStatus === 'confirm' && (
            <span className="mt-2 block text-[11px] text-warning">Not in the offline dictionary. Confirm to add it.</span>
          )}
          {addStatus === 'failed' && (
            <span className="mt-2 block text-[11px] text-danger">{storeError ?? 'Could not add this word.'}</span>
          )}
        </span>
      )}
    </span>
  );
}

export function InteractiveSentence({ sentence, highlightTerm = '' }: InteractiveSentenceProps) {
  const languagePair = useLanguageStore((state) => state.pair);
  return sentenceSections(sentence, highlightTerm, languagePair).flatMap((section, sectionIndex) =>
    section.text.split(WORD_SPLIT_PATTERN).map((part, partIndex) => {
      const normalizedPart = normalizeVocabularyTerm(part, languagePair.learningLanguage);
      const key = `${sectionIndex}:${partIndex}:${normalizedPart}`;
      if (!WORD_ONLY_PATTERN.test(part)) return <span key={key}>{part}</span>;
      return <InteractiveWord key={key} text={part} highlighted={section.highlighted} />;
    }),
  );
}
