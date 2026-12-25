import { knowledgeEntries } from './knowledge';
import { wordPattern } from './english-words';
import glossary from './learner-glossary.json' with { type: 'json' };

// Original short senses are a reading aid. They are never added to the course
// graph or used as authoritative translations of a sentence.
const clean = (s: string) =>
  s
    .toLowerCase()
    .trim()
    .replaceAll('’', "'")
    .replace(/\s+/g, ' ')
    .replace(/^[“"(]+|[.,!?;:”)"]+$/g, '');
const units = new Map(knowledgeEntries.map((e) => [clean(e.term), e]));
const forms = new Map(Object.entries(glossary.forms));
const common = new Map<string, string>(Object.entries(glossary.glosses));
for (const e of knowledgeEntries) for (const alias of e.aliases) forms.set(alias, clean(e.term));

export const glossaryCount = common.size;
export { wordPattern } from './english-words';

// Never strip a suffix blindly (e.g. "business" or "news"). Only resolve
// attested forms to a known headword.
export function dictionaryEntry(text: string) {
  const word = clean(text);
  const lemma = forms.get(word) || word;
  const entry = units.get(lemma);
  const gloss = common.get(word) || common.get(lemma);
  return { word, lemma, entry, gloss, meaning: gloss || entry?.zh };
}

// Match the longest phrase covering the actual click, including repeated
// tokens. Spaces alone may join tokens, never intervening punctuation.
export function phraseAt(context: string, offset: number) {
  const tokens = [...context.matchAll(wordPattern)];
  const at = tokens.findIndex((t) => t.index === offset);
  if (at < 0) return;
  for (let size = Math.min(6, tokens.length); size > 1; size--) {
    for (
      let first = Math.max(0, at - size + 1);
      first <= at && first + size <= tokens.length;
      first++
    ) {
      const last = tokens[first + size - 1];
      const phrase = context.slice(tokens[first].index, last.index! + last[0].length);
      if (/[^a-zà-öø-ÿ'’\s-]/i.test(phrase)) continue;
      const match = dictionaryEntry(phrase);
      if (match.meaning && (!match.entry || match.entry.example !== match.entry.term))
        return { phrase, ...match };
    }
  }
}
export function readingHelp(text: string) {
  return [...new Set((text.match(wordPattern) || []).map(clean))]
    .map(dictionaryEntry)
    .filter((m) => m.meaning)
    .slice(0, 12);
}
