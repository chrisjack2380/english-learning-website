import { english, focusWord, quote, subjectWords, type StudyItem, type SourcePage } from './course';
import { optionOrder } from '../option-order';
import { rowNote } from './guidance';

export type Neighbor = {
  term: string;
  page: number;
  line: string;
  before?: string;
  after?: string;
  label?: string;
  note?: string;
};
// A single-word row can have a printed part of speech after its pronunciation.
// Read the label only on this row. Never use a definition as a new option.
function printedClass(text: string, end: number) {
  const tag = text
    .slice(end, end + 128)
    .match(
      /^[ \t]*(?:(?:\/[^/\n]{1,90}\/|\[[^\]\n]{1,90}\])[ \t]*)?\(?(n|v|vi|vt|adj|adv|prep|pron|conj|det|aux|interj|num)\./i,
    )?.[1]
    .toLowerCase();
  return tag?.startsWith('v') ? 'v' : tag;
}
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
      const label =
        words.length === 1 ? printedClass(byPage.get(item.page)!, item.line.end) : undefined;
      if (examples.some((e) => e.before === before && e.after === after && e.label === label))
        continue;
      const entry: Neighbor = { term, page: item.page, line, before, after, label };
      if (words.length === 1) entry.note = rowNote(byPage.get(item.page)!, item.line);
      if (examples.length < 5) examples.push(entry);
      else if (before && after) {
        // Keep dictionary entries. A full context can replace one from a sentence edge.
        const incomplete = examples.findIndex((e) => !standalone(e) && (!e.before || !e.after));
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
  /^(?:not|never|no|yes|again|also|just|still|too|very|quite|now|then|here|there|already|more|less|few|much|many|only|please|instead|today|tomorrow|yesterday)$/,
];
const groupOf = (word: string) => grammarGroups.findIndex((pattern) => pattern.test(word));
// Use grammar clues only for ranking, never for marking. Without a shared
// position, word class, or list of headwords, omit the comparison.
const nounCue =
  /^(?:the|an?|that|this|next|last|first|second|every|our|their|my|her|his|your|no|another|each|its|some|many|several|few|more|less|new|old|front|blue|small|big|large|by|on|in|from|near|which|what|same|original)$/;
const verbCue =
  /^(?:to|please|should|will|can|would|could|must|you|they|we|i|he|she|it|not|might|may)$/;
function likelyRole(word: string, before?: string, after?: string) {
  if (
    /^(?:new|old|original|different|important|small|big|large|quiet|long|short|front)$/.test(
      word,
    ) &&
    after
  )
    return 'adj';
  if (before && nounCue.test(before)) return 'n';
  if (before && verbCue.test(before)) return 'v';
  if (after && /^(?:at|from|until|by|to|on|with|the|an?)$/.test(after)) return 'v';
}
function standalone(w: Neighbor) {
  return !w.before && !w.after;
}
function slot(before?: string, after?: string) {
  return before && after ? before + '|' + after : '';
}

// Suggest a meaningful gap when the book repeats a frame with one change.
// Reuse the saved choice on subsequent visits, even if a better slot exists.
export function recommendedFocus(pool: Neighbor[], line: string) {
  const spans = subjectWords(line);
  const words = spans.map((span) => quote(line, span).toLowerCase());
  if (words.length < 2) return focusWord(line);
  const numbers = new Map<string, number>();
  const slots = new Map<string, number>();
  for (const [i, word] of words.entries()) {
    if (!i) continue;
    const group = groupOf(word);
    if (group === 0) numbers.set(words[i - 1], i);
    if (group < 0 && words[i + 1]) slots.set(slot(words[i - 1], words[i + 1]), i);
  }
  let paired: number | undefined, number: number | undefined;
  for (const peer of pool) {
    if (!peer.before) continue;
    const pos = slots.get(slot(peer.before, peer.after));
    const index = numbers.get(peer.before);
    if (pos === undefined && index === undefined) continue;
    const word = peer.term.toLowerCase();
    if (words.includes(word)) continue;
    const group = groupOf(word);
    if (index !== undefined && group === 0) {
      // Keep "eight" visible in "eight fifteen / eight fifty".
      if (groupOf(peer.before) === 0) return spans[index];
      if (!words[index + 1] || groupOf(words[index + 1]) !== 0) number ??= index;
    }
    if (pos !== undefined && group < 0) paired ??= pos;
  }
  const best = number !== undefined && groupOf(words[number - 1]) < 0 ? number : (paired ?? number);
  return best === undefined ? focusWord(line) : spans[best];
}

export function nearbyWords(pool: Neighbor[], target: string, line: string, page: number) {
  const words = subjectWords(line).map((w) => quote(line, w).toLowerCase());
  const present = new Set(words);
  const key = target.toLowerCase();
  const at = words.indexOf(key);
  const group = groupOf(key);
  const single = words.length === 1;
  const contexts = single ? pool.filter((w) => w.term.toLowerCase() === key) : [];
  const label =
    contexts.find((w) => w.page === page && w.label)?.label ?? contexts.find((w) => w.label)?.label;
  const before = words[at - 1],
    after = words[at + 1];
  const role = likelyRole(key, before, after);
  const matchingNumbers =
    group === 0 &&
    before &&
    pool.some(
      (item) =>
        item.before === before &&
        groupOf(item.term.toLowerCase()) === 0 &&
        !present.has(item.term.toLowerCase()),
    );
  const stem = key.slice(0, 2);
  const tail = key.slice(-2);
  const choices: { rank: number; word: Neighbor }[] = [];
  for (const item of pool) {
    const word = item.term.toLowerCase();
    if (present.has(word) || group !== groupOf(word) || (word.length < 2 && group < 0)) continue;
    // "eight fifteen" needs another minute expression, not a platform number.
    if (matchingNumbers && before !== item.before) continue;
    if (
      group === 0 &&
      before &&
      groupOf(before) === 0 &&
      (!item.before || groupOf(item.before) !== 0)
    )
      continue;
    const sameBefore = !!item.before && item.before === before;
    const sameAfter = !!item.after && item.after === after;
    const sameSlot =
      single &&
      !!item.before &&
      !!item.after &&
      contexts.some((w) => w.before === item.before && w.after === item.after);
    const distance = Math.abs(word.length - key.length);
    const otherRole = item.label || likelyRole(word, item.before, item.after);
    const sameRole = !!role && role === otherRole;
    if (single) {
      if (!sameSlot && (!standalone(item) || (label && label !== item.label))) continue;
    } else if (group < 0) {
      if (role && otherRole && !sameRole) continue;
      if (
        !sameBefore &&
        !sameAfter &&
        !sameRole &&
        !(role === 'n' && standalone(item) && !item.label)
      )
        continue;
      if (role === 'v' && key.endsWith('s') !== word.endsWith('s')) continue;
      if (
        role === 'n' &&
        !sameAfter &&
        !sameBefore &&
        key.endsWith('s') !== word.endsWith('s') &&
        (/^(few|many|several)$/.test(before || '') ||
          /^(few|many|several)$/.test(item.before || ''))
      )
        continue;
    }
    const rank =
      Number(sameSlot) * 28 +
      Number(sameRole) * 7 +
      Number(sameBefore) * 11 +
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
