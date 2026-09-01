export const SUPPORTED_LANGUAGES = ['English', 'Turkish'] as const;

export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export interface LanguagePair {
  learningLanguage: SupportedLanguage;
  translationLanguage: SupportedLanguage;
}

export interface LanguageOption {
  code: SupportedLanguage;
  label: string;
  flag: string;
  shortCode: string;
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: 'English', label: 'English', flag: '🇬🇧', shortCode: 'EN' },
  { code: 'Turkish', label: 'Türkçe', flag: '🇹🇷', shortCode: 'TR' },
];

export const DEFAULT_LANGUAGE_PAIR: LanguagePair = {
  learningLanguage: 'English',
  translationLanguage: 'Turkish',
};

const LANGUAGE_LABELS: Record<SupportedLanguage, Set<string>> = {
  English: new Set([
    'en', 'eng', 'english', 'ingilizce', 'anglais', 'englisch', 'ingles', 'inglese',
  ]),
  Turkish: new Set([
    'tr', 'tur', 'turkish', 'turkce', 'turkisch', 'turc', 'turco',
  ]),
};

export function normalizeLanguageLabel(value: string): string {
  return value
    .trim()
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase('en-US');
}

export function identifySupportedLanguage(value: string): SupportedLanguage | null {
  const normalized = normalizeLanguageLabel(value);
  return SUPPORTED_LANGUAGES.find((language) => LANGUAGE_LABELS[language].has(normalized)) ?? null;
}

export function isSupportedLanguage(value: string | null | undefined): value is SupportedLanguage {
  return value === 'English' || value === 'Turkish';
}

export function languageOption(language: SupportedLanguage): LanguageOption {
  return LANGUAGE_OPTIONS.find((option) => option.code === language) ?? LANGUAGE_OPTIONS[0];
}

export function languagePairKey(pair: LanguagePair): string {
  return `${pair.learningLanguage}:${pair.translationLanguage}`;
}

export function sameLanguagePair(first: LanguagePair, second: LanguagePair): boolean {
  return first.learningLanguage === second.learningLanguage
    && first.translationLanguage === second.translationLanguage;
}

export function normalizeVocabularyTerm(value: string, language: SupportedLanguage): string {
  let normalized = value
    .normalize('NFKC')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u2010-\u2015]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase(language === 'Turkish' ? 'tr-TR' : 'en-US');

  if (language === 'English') {
    normalized = normalized.replace(/^to\s+(?=\p{L})/u, '');
  }

  return normalized;
}
