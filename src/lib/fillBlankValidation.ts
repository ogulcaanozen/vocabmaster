function termPattern(term: string): RegExp {
  const escaped = term
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\s+/gu, '\\s+');
  return new RegExp(`(^|[^\\p{L}\\p{N}'])${escaped}(?=$|[^\\p{L}\\p{N}'])`, 'iu');
}

export function validateFillBlankQuestion(sentence: string, correctWord: string): string | null {
  const cleaned = sentence
    .trim()
    .replace(/^["'`]+|["'`]+$/gu, '')
    .replace(/\s+/gu, ' ');
  const blankMarkers = cleaned.match(/_{2,}/gu) ?? [];
  if (blankMarkers.length !== 1 || blankMarkers[0] !== '___') return null;
  if (termPattern(correctWord).test(cleaned)) return null;
  if (cleaned.replace('___', '').trim().length < 8) return null;
  return cleaned;
}

export function createFallbackFillBlank(
  sentence: string | null | undefined,
  correctWord: string,
): string | null {
  if (!sentence) return null;
  const candidate = sentence.trim().replace(termPattern(correctWord), '$1___');
  return validateFillBlankQuestion(candidate, correctWord);
}
