import {
  areEnglishTermVariants,
  findEnglishTermMatches,
  sentenceContainsEnglishTerm,
  type EnglishTermMatch,
} from './englishTermMatching';
import { normalizeVocabularyTerm, type SupportedLanguage } from './languages';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function findVocabularyTermMatches(
  sentence: string,
  term: string,
  language: SupportedLanguage,
): EnglishTermMatch[] {
  if (language === 'English') return findEnglishTermMatches(sentence, term);

  const normalizedTerm = normalizeVocabularyTerm(term, language);
  if (!normalizedTerm) return [];
  const pattern = new RegExp(`(?<!\\p{L})${escapeRegex(normalizedTerm)}(?!\\p{L})`, 'giu');
  return Array.from(sentence.matchAll(pattern), (match) => ({
    start: match.index ?? 0,
    end: (match.index ?? 0) + match[0].length,
  }));
}

export function sentenceContainsVocabularyTerm(
  sentence: string,
  term: string,
  language: SupportedLanguage,
): boolean {
  if (language === 'English') return sentenceContainsEnglishTerm(sentence, term);
  return findVocabularyTermMatches(sentence, term, language).length > 0;
}

export function areVocabularyTermVariants(
  first: string,
  second: string,
  language: SupportedLanguage,
): boolean {
  if (language === 'English') return areEnglishTermVariants(first, second);
  return normalizeVocabularyTerm(first, language) === normalizeVocabularyTerm(second, language);
}
