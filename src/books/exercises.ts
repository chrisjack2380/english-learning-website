import { english, quote, subjectWords, type StudyItem, type SourcePage } from './course';
import { optionOrder } from '../option-order';

export type Neighbor = {
  term: string;
  page: number;
  line: string;
  before?: string;
  after?: string;
};
export function bookPool(pages: SourcePage[], items: StudyItem[]) {
  const byPage = new Map(pages.map((p) => [p.number, p.text]));
  // Keep a few distinct contexts per spelling. An early glossary row
  // must not hide the later examples that actually match the gap.
  const vocabulary = new Map<string, Neighbor[]>();
  for (const item of items) {
    const line = quote(byPage.get(item.page)!, item.line);
    const words = subjectWords(line).map((span) => quote(line, span));
    for (const [i, term] of words.entries()) {
      const key = term.toLowerCase();
      const examples = vocabulary.get(key) || [];
      const before = words[i - 1]?.toLowerCase();
      const after = words[i + 1]?.toLowerCase();
      if (examples.some((e) => e.before === before && e.after === after)) continue;
      const entry = { term, page: item.page, line, before, after };
      if (examples.length < 5) examples.push(entry);
      else if (before && after) {
        const incomplete = examples.findIndex((e) => !e.before || !e.after);
        if (incomplete >= 0) examples[incomplete] = entry;
      }
      vocabulary.set(key, examples);
    }
  }
  return Array.from(vocabulary.values()).flat();
}

// Concordance lines are literal excerpts of accepted pages. A nearby
// Chinese annotation is shown as printed, never assigned as a translation.
export function references(pages: SourcePage[], target: string, item: StudyItem) {
  const result: { page: number; before: string; word: string; after: string }[] = [];
  const seen = new Set<string>();
  const key = target.toLowerCase();
  for (const page of pages) {
    if (!page.text.toLowerCase().includes(key)) continue;
    for (const row of page.text.matchAll(/[^\n]+/g)) {
      const excerpt = row[0];
      if (seen.has(excerpt)) continue;
      if (
        page.number === item.page &&
        row.index < item.line.end &&
        row.index + excerpt.length > item.line.start &&
        !/[\u3400-\u9fff]/.test(excerpt)
      )
        continue;
      const token = Array.from(excerpt.matchAll(english)).find((m) => m[0].toLowerCase() === key);
      if (!token) continue;
      seen.add(excerpt);
      const end = token.index + token[0].length;
      result.push({
        page: page.number,
        before: excerpt.slice(Math.max(0, token.index - 80), token.index),
        word: token[0],
        after: excerpt.slice(end, end + 100),
      });
      if (result.length === 4) return result;
    }
  }
  return result;
}

// These groups rank evidence inside this book only. No word from a
// category list can become an option unless it occurs on a confirmed page.
const grammarGroups = [
  /^(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million)$/,
  /^(?:i|you|he|she|they|we|it|him|them|us|me|her|its|his|our|their|your|my)$/,
  /^(?:a|an|the|this|that|these|those|some|any|each|every)$/,
  /^(?:same|next|other|another|previous|last|first|final|second|third|fourth|fifth)$/,
  /^(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)$/,
  /^(?:can|could|will|would|shall|should|must|may|might)$/,
  /^(?:am|is|are|was|were|be|been|being|do|does|did|has|have|had)$/,
  /^(?:at|by|for|from|in|into|of|on|to|over|under|with|before|after|without|through)$/,
  /^(?:who|what|when|where|which|why|how)$/,
  /^(?:and|or|but|so|because|although|if|while|unless|until)$/,
  /^(?:not|never|no|yes|again|also|just|still|too|very|quite|now|then|here|there|already|more|less|few|much|many)$/,
];
const groupOf = (word: string) => grammarGroups.findIndex((pattern) => pattern.test(word));
// Only rank by likely role. These cues are deliberately not used for marking.
const nounCue =
  /^(?:the|an?|that|this|next|last|first|second|every|our|their|my|her|his|your|no|another|each|its|some|many|several|few|more|less|new|old|front|blue|small|big|large|by|on|in)$/;
const verbCue =
  /^(?:to|please|should|will|can|would|could|must|you|they|we|i|he|she|not|might|may)$/;
function likelyRole(before?: string, after?: string) {
  if (before && nounCue.test(before)) return 'noun';
  if (before && verbCue.test(before)) return 'verb';
  if (after && /^(?:at|from|until|by|to|on|with|the|an?)$/.test(after)) return 'verb';
}
export function nearbyWords(pool: Neighbor[], target: string, line: string, page: number) {
  const words = subjectWords(line).map((w) => quote(line, w).toLowerCase());
  const present = new Set(words);
  const key = target.toLowerCase();
  const at = words.indexOf(key);
  const group = groupOf(key);
  const role = likelyRole(words[at - 1], words[at + 1]);
  const stem = key.slice(0, 2);
  const tail = key.slice(-2);
  const choices: { rank: number; word: Neighbor }[] = [];
  for (const item of pool) {
    const word = item.term.toLowerCase();
    if (present.has(word) || group !== groupOf(word) || (word.length < 2 && group < 0)) continue;
    // Prefer a similar slot ("the train leaves" / "the bus leaves").
    const sameBefore = !!item.before && item.before === words[at - 1];
    const sameAfter = !!item.after && item.after === words[at + 1];
    const distance = Math.abs(word.length - key.length);
    const otherRole = likelyRole(item.before, item.after);
    const sameRole = !!role && role === otherRole;
    if (
      group < 0 &&
      !sameBefore &&
      !sameAfter &&
      !sameRole &&
      (distance > 3 || (role && otherRole))
    )
      continue;
    const rank =
      Number(sameRole) * 7 +
      Number(sameBefore) * 9 +
      Number(sameAfter) * 9 +
      Number(word.endsWith(tail)) * 4 +
      Number(word.startsWith(stem)) * 4 +
      Number(key.endsWith('s') === word.endsWith('s')) * 3 +
      Number(item.page === page) * 2 -
      Math.min(4, distance);
    if (!choices[1] || choices[1].rank < rank) {
      const match = choices.findIndex((c) => c.word.term.toLowerCase() === word);
      if (match !== -1) {
        if (choices[match].rank >= rank) continue;
        choices.splice(match, 1);
      }
      choices.push({ rank, word: item });
      choices.sort((a, b) => b.rank - a.rank);
      choices.length = Math.min(2, choices.length);
    }
  }
  return choices.map((c) => c.word);
}

export function scrambled(chunks: string[], key: string) {
  const order = optionOrder(
    chunks.map((_, i) => String(i)),
    key,
    'rebuild',
  ).map(Number);
  const isSame = () => order.every((i, j) => chunks[i] === chunks[j]);
  if (order.length > 1 && isSame()) order.push(order.shift()!);
  return order;
}

export function firstDifference(value: string, expected: string) {
  const tokens = (s: string) =>
    s
      .toLowerCase()
      .replaceAll('’', "'")
      .match(/[a-z0-9]+(?:['.-][a-z0-9]+)*/g) || [];
  const got = tokens(value),
    want = tokens(expected);
  for (let i = 0; i < Math.max(got.length, want.length); i++) {
    if (got[i] !== want[i]) return i + 1;
  }
  return null;
}
