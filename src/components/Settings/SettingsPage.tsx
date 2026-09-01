import { useState } from 'react';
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

  const handleSave = async () => {
    await savePair(draft);
    setSaved(true);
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

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleSave}
            disabled={loading}
            className="rounded-lg bg-primary px-5 py-2.5 font-medium text-white hover:bg-primary-dark disabled:opacity-50 cursor-pointer"
          >
            {loading ? 'Saving…' : 'Save language settings'}
          </button>
          {saved && <span className="text-sm text-success">Settings saved.</span>}
        </div>

        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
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
