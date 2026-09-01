interface LexicalToken {
  text: string;
  start: number;
  end: number;
}

export interface EnglishTermMatch {
  start: number;
  end: number;
}

const IRREGULAR_GROUPS: Record<string, string[]> = {
  be: ['am', 'is', 'are', 'was', 'were', 'been', 'being'],
  bad: ['worse', 'worst'],
  begin: ['began', 'begun', 'beginning'],
  break: ['broke', 'broken', 'breaking'],
  bring: ['brought', 'bringing'],
  build: ['built', 'building'],
  buy: ['bought', 'buying'],
  catch: ['caught', 'catching'],
  choose: ['chose', 'chosen', 'choosing'],
  come: ['came', 'coming'],
  do: ['does', 'did', 'done', 'doing'],
  drink: ['drank', 'drunk', 'drinking'],
  drive: ['drove', 'driven', 'driving'],
  eat: ['ate', 'eaten', 'eating'],
  fall: ['fell', 'fallen', 'falling'],
  feel: ['felt', 'feeling'],
  far: ['farther', 'farthest', 'further', 'furthest'],
  fight: ['fought', 'fighting'],
  find: ['found', 'finding'],
  forget: ['forgot', 'forgotten', 'forgetting'],
  get: ['got', 'gotten', 'getting'],
  give: ['gave', 'given', 'giving'],
  go: ['goes', 'went', 'gone', 'going'],
  good: ['better', 'best'],
  have: ['has', 'had', 'having'],
  hear: ['heard', 'hearing'],
  hold: ['held', 'holding'],
  keep: ['kept', 'keeping'],
  know: ['knew', 'known', 'knowing'],
  leave: ['left', 'leaving'],
  little: ['less', 'least'],
  lose: ['lost', 'losing'],
  make: ['made', 'making'],
  many: ['more', 'most'],
  mean: ['meant', 'meaning'],
  meet: ['met', 'meeting'],
  pay: ['paid', 'paying'],
  ride: ['rode', 'ridden', 'riding'],
  run: ['ran', 'running'],
  say: ['said', 'saying'],
  see: ['saw', 'seen', 'seeing'],
  send: ['sent', 'sending'],
  sing: ['sang', 'sung', 'singing'],
  sit: ['sat', 'sitting'],
  sleep: ['slept', 'sleeping'],
  speak: ['spoke', 'spoken', 'speaking'],
  stand: ['stood', 'standing'],
  swim: ['swam', 'swum', 'swimming'],
  take: ['took', 'taken', 'taking'],
  teach: ['taught', 'teaching'],
  think: ['thought', 'thinking'],
  understand: ['understood', 'understanding'],
  use: ['uses', 'used', 'using'],
  wear: ['wore', 'worn', 'wearing'],
  win: ['won', 'winning'],
  write: ['wrote', 'written', 'writing'],
};

const IRREGULAR_LEMMA = new Map<string, string>();
for (const [lemma, forms] of Object.entries(IRREGULAR_GROUPS)) {
  IRREGULAR_LEMMA.set(lemma, lemma);
  for (const form of forms) IRREGULAR_LEMMA.set(form, lemma);
}

function normalizeToken(value: string): string {
  return value
    .normalize('NFKC')
    .replace(/[\u2018\u2019]/gu, "'")
    .replace(/[\u00ad\u2010-\u2015\u2212]/gu, '-')
    .toLocaleLowerCase('en-US');
}

function lexicalTokens(value: string): LexicalToken[] {
  return [...value.matchAll(/\p{L}+(?:['’\u2018\u2010-\u2015-]\p{L}+)*/gu)].map((match) => ({
    text: normalizeToken(match[0]),
    start: match.index,
    end: match.index + match[0].length,
  }));
}

function addCandidate(candidates: Set<string>, value: string): void {
  if (value.length >= 2) candidates.add(value);
}

function addUndoubled(candidates: Set<string>, value: string): void {
  if (value.length >= 3 && value.at(-1) === value.at(-2)) {
    addCandidate(candidates, value.slice(0, -1));
  }
}

function tokenLemmas(value: string): Set<string> {
  const token = normalizeToken(value);
  const candidates = new Set<string>([token]);
  const irregular = IRREGULAR_LEMMA.get(token);
  if (irregular) candidates.add(irregular);

  if (token.endsWith("'s") && token.length > 3) addCandidate(candidates, token.slice(0, -2));
  if (token.endsWith("s'") && token.length > 3) addCandidate(candidates, token.slice(0, -1));

  if (token.endsWith('ies') && token.length > 4) {
    addCandidate(candidates, token.slice(0, -3) + 'y');
  } else if (token.endsWith('ves') && token.length > 4) {
    addCandidate(candidates, token.slice(0, -3) + 'f');
    addCandidate(candidates, token.slice(0, -3) + 'fe');
  } else if (token.endsWith('men') && token.length > 4) {
    addCandidate(candidates, token.slice(0, -3) + 'man');
  }

  if (/(?:sses|shes|ches|xes|zes|oes)$/u.test(token)) {
    addCandidate(candidates, token.slice(0, -2));
  }
  if (token.endsWith('s') && token.length > 3 && !token.endsWith('ss')) {
    addCandidate(candidates, token.slice(0, -1));
  }

  if (token.endsWith('ied') && token.length > 4) {
    addCandidate(candidates, token.slice(0, -3) + 'y');
  } else if (token.endsWith('ed') && token.length > 4) {
    const withoutEd = token.slice(0, -2);
    addCandidate(candidates, withoutEd);
    addCandidate(candidates, token.slice(0, -1));
    addUndoubled(candidates, withoutEd);
  }

  if (token.endsWith('ing') && token.length > 5) {
    const withoutIng = token.slice(0, -3);
    addCandidate(candidates, withoutIng);
    addCandidate(candidates, withoutIng + 'e');
    addUndoubled(candidates, withoutIng);
    if (token.endsWith('ying')) addCandidate(candidates, token.slice(0, -4) + 'ie');
  }

  return candidates;
}

export function areEnglishTermVariants(left: string, right: string): boolean {
  const normalizedLeft = normalizeToken(left);
  const normalizedRight = normalizeToken(right);
  if (normalizedLeft === normalizedRight) return true;

  const leftParts = normalizedLeft.split('-');
  const rightParts = normalizedRight.split('-');
  if (leftParts.length === rightParts.length && leftParts.length > 1) {
    return leftParts.every((part, index) => areEnglishTermVariants(part, rightParts[index]));
  }

  const leftLemmas = tokenLemmas(normalizedLeft);
  const rightLemmas = tokenLemmas(normalizedRight);
  for (const lemma of leftLemmas) {
    if (rightLemmas.has(lemma)) return true;
  }
  return false;
}

export function findEnglishTermMatches(sentence: string, term: string): EnglishTermMatch[] {
  const sentenceTokens = lexicalTokens(sentence);
  const rawTermTokens = lexicalTokens(term);
  const termTokens = rawTermTokens.length > 1 && rawTermTokens[0]?.text === 'to'
    ? rawTermTokens.slice(1)
    : rawTermTokens;
  if (termTokens.length === 0 || sentenceTokens.length < termTokens.length) return [];

  const matches: EnglishTermMatch[] = [];
  for (let startIndex = 0; startIndex <= sentenceTokens.length - termTokens.length; startIndex += 1) {
    const sentenceWindow = sentenceTokens.slice(startIndex, startIndex + termTokens.length);
    const wordsMatch = sentenceWindow.every((token, index) =>
      areEnglishTermVariants(token.text, termTokens[index].text));
    if (!wordsMatch) continue;

    const separatorsMatch = sentenceWindow.slice(1).every((token, index) => {
      const previous = sentenceWindow[index];
      return /^[\s\p{Pd}-]*$/u.test(sentence.slice(previous.end, token.start));
    });
    if (!separatorsMatch) continue;

    matches.push({
      start: sentenceWindow[0].start,
      end: sentenceWindow.at(-1)?.end ?? sentenceWindow[0].end,
    });
    startIndex += termTokens.length - 1;
  }
  return matches;
}

export function sentenceContainsEnglishTerm(sentence: string, term: string): boolean {
  return findEnglishTermMatches(sentence, term).length > 0;
}
