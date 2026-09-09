import { useEffect, useState } from 'react';
import {
  DISCOVERY_LEVEL_COUNTS,
  getDiscoveryLevels,
  updateDiscoveryLevels,
} from '../../lib/discovery';
import {
  DEFAULT_DISCOVERY_LEVELS,
  DISCOVERY_LEVELS,
  type DiscoveryLevel,
} from '../../lib/discoveryLevels';
import {
  LANGUAGE_OPTIONS,
  languageOption,
  type LanguagePair,
  type SupportedLanguage,
} from '../../lib/languages';
import { useLanguageStore } from '../../stores/languageStore';

export function SettingsPage() {
  const storedPair = useLanguageStore((state) => state.pair);
  const loading = useLanguageStore((state) => state.loading);
  const error = useLanguageStore((state) => state.error);
  const savePair = useLanguageStore((state) => state.savePair);
  const [draft, setDraft] = useState<LanguagePair>(storedPair);
  const [saved, setSaved] = useState(false);
  const [levelDraft, setLevelDraft] = useState<DiscoveryLevel[]>([
    ...DEFAULT_DISCOVERY_LEVELS,
  ]);
  const [levelsLoading, setLevelsLoading] = useState(true);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getDiscoveryLevels()
      .then((levels) => {
        if (!cancelled) setLevelDraft(levels);
      })
      .catch((loadError) => {
        if (!cancelled) setSettingsError(String(loadError));
      })
      .finally(() => {
        if (!cancelled) setLevelsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const setLearningLanguage = (learningLanguage: SupportedLanguage) => {
    setSaved(false);
    setDraft((current) => ({
      learningLanguage,
      translationLanguage: current.translationLanguage === learningLanguage
        ? current.learningLanguage
        : current.translationLanguage,
    }));
  };

  const setTranslationLanguage = (translationLanguage: SupportedLanguage) => {
    setSaved(false);
    setDraft((current) => ({
      learningLanguage: current.learningLanguage === translationLanguage
        ? current.translationLanguage
        : current.learningLanguage,
      translationLanguage,
    }));
  };

  const toggleDiscoveryLevel = (level: DiscoveryLevel) => {
    setSaved(false);
    setLevelDraft((current) => {
      const selected = current.includes(level);
      if (selected && current.length === 1) return current;
      const next = selected
        ? current.filter((item) => item !== level)
        : [...current, level];
      return DISCOVERY_LEVELS.filter((item) => next.includes(item));
    });
  };

  const handleSave = async () => {
    setSettingsError(null);
    try {
      await Promise.all([
        savePair(draft),
        updateDiscoveryLevels(levelDraft),
      ]);
      setSaved(true);
    } catch (saveError) {
      setSettingsError(String(saveError));
    }
  };

  const learning = languageOption(draft.learningLanguage);
  const translation = languageOption(draft.translationLanguage);

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-8">
      <div>
        <h2 className="text-2xl font-bold">Settings</h2>
        <p className="mt-1 text-sm text-text-dim">
          Choose the vocabulary language you are learning and the language used for meanings.
        </p>
      </div>

      <section className="space-y-6 rounded-xl border border-surface-lighter bg-surface p-6">
        <div className="grid gap-5 md:grid-cols-2">
          <label>
            <span className="mb-2 block text-sm font-medium text-text">Language I am learning</span>
            <select
              value={draft.learningLanguage}
              onChange={(event) => setLearningLanguage(event.target.value as SupportedLanguage)}
              className="w-full rounded-lg border border-surface-lighter bg-surface-light px-4 py-3 text-text focus:border-primary focus:outline-none"
            >
              {LANGUAGE_OPTIONS.map((option) => (
                <option key={option.code} value={option.code}>
                  {option.flag} {option.label}
                </option>
              ))}
            </select>
          </label>

          <label>
            <span className="mb-2 block text-sm font-medium text-text">Translate meanings into</span>
            <select
              value={draft.translationLanguage}
              onChange={(event) => setTranslationLanguage(event.target.value as SupportedLanguage)}
              className="w-full rounded-lg border border-surface-lighter bg-surface-light px-4 py-3 text-text focus:border-primary focus:outline-none"
            >
              {LANGUAGE_OPTIONS.map((option) => (
                <option key={option.code} value={option.code}>
                  {option.flag} {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <button
          type="button"
          onClick={() => setDraft({
            learningLanguage: draft.translationLanguage,
            translationLanguage: draft.learningLanguage,
          })}
          className="rounded-lg border border-surface-lighter px-4 py-2 text-sm text-text-muted hover:border-primary/50 hover:text-text cursor-pointer"
        >
          ⇄ Swap languages
        </button>

        <div className="rounded-lg bg-primary/10 px-4 py-3">
          <p className="font-medium text-primary-light">
            {learning.flag} {draft.learningLanguage} words → {translation.flag} {draft.translationLanguage} meanings
          </p>
          <p className="mt-1 text-xs leading-relaxed text-text-muted">
            Words, learning cards, exercises, statistics, and Google imports are kept separate for this direction.
            Switching back restores the other direction's data and review schedule.
          </p>
        </div>

        <div className="border-t border-surface-lighter pt-6">
          <div>
            <h3 className="font-semibold text-text">Discover vocabulary levels</h3>
            <p className="mt-1 text-sm leading-relaxed text-text-muted">
              Choose which English levels can appear in Discover. At least one level must remain enabled.
            </p>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {DISCOVERY_LEVELS.map((level) => {
              const selected = levelDraft.includes(level);
              const onlySelected = selected && levelDraft.length === 1;
              const description = level === 'B2'
                ? 'Upper-intermediate'
                : level === 'C1'
                  ? 'Advanced'
                  : 'Mastery';
              return (
                <button
                  key={level}
                  type="button"
                  aria-pressed={selected}
                  aria-label={`${selected ? 'Disable' : 'Enable'} ${level} discovery words`}
                  onClick={() => toggleDiscoveryLevel(level)}
                  disabled={levelsLoading || onlySelected}
                  className={`rounded-xl border p-4 text-left transition-colors ${
                    selected
                      ? 'border-success bg-success/15 text-text'
                      : 'border-surface-lighter bg-surface-light text-text-muted hover:border-primary/50'
                  } disabled:cursor-not-allowed`}
                >
                  <span className="flex items-center justify-between gap-3">
                    <span className="text-lg font-bold">{level}</span>
                    <span className={`flex h-5 w-5 items-center justify-center rounded border text-xs ${
                      selected
                        ? 'border-success bg-success text-white'
                        : 'border-text-dim'
                    }`}>
                      {selected ? '✓' : ''}
                    </span>
                  </span>
                  <span className="mt-2 block text-xs">{description}</span>
                  <span className="mt-1 block text-xs text-text-dim">
                    {DISCOVERY_LEVEL_COUNTS[level].toLocaleString()} words
                  </span>
                </button>
              );
            })}
          </div>

          <p className="mt-3 text-xs text-text-dim">
            B2 is off by default, so new users begin with the C1 and C2 collections.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleSave}
            disabled={loading || levelsLoading}
            className="rounded-lg bg-primary px-5 py-2.5 font-medium text-white hover:bg-primary-dark disabled:opacity-50 cursor-pointer"
          >
            {loading ? 'Saving…' : 'Save settings'}
          </button>
          {saved && <span className="text-sm text-success">Settings saved.</span>}
        </div>

        {(error || settingsError) && (
          <p role="alert" className="text-sm text-danger">{settingsError ?? error}</p>
        )}
      </section>

      {draft.learningLanguage === 'Turkish' && (
        <p className="rounded-lg border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-text-muted">
          The bundled offline spelling dictionary currently validates English terms only. Turkish words are still
          normalized, stored, translated, taught, and exercised in the selected direction.
        </p>
      )}
    </div>
  );
}
