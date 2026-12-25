import { optionOrder } from './option-order';
import comparisons from './contrasts.json' with { type: 'json' };
import type { KnowledgeRecord } from './knowledge-learning';

export type Contrast = { term: string; meaning: string; form?: string };
const pairs = new Map<string, Contrast[]>(
  Object.entries(comparisons).map(([key, list]) => [
    key.toLowerCase(),
    list.map(([term, meaning, form]) => ({ term, meaning, form })),
  ]),
);

// A few sentence gaps need an inflected form or no final punctuation.
// Keep every option in the same form as the actual gap.
pairs.set('missed', [
  { term: 'caught', meaning: '赶上了' },
  { term: 'boarded', meaning: '登上了' },
  { term: 'changed', meaning: '更换了' },
]);
pairs.set(
  'hello',
  pairs.get('hello!')!.map((p) => ({ ...p, term: p.term.replace(/!$/, '') })),
);

export function recallRound(record?: KnowledgeRecord) {
  return (record?.recognitions || 0) + (record?.lapses || 0) + (record?.assisted || 0);
}

// Rotate one peer at a time, keeping a prompt stable until the learner submits.
// The neighbors are original contrast items, independent of a learner's history.
export function contrastsFor(term: string, round = 0): Contrast[] {
  const pool = pairs.get(term.toLowerCase()) || [];
  if (!pool.length) return [];
  return [pool[round % pool.length], pool[(round + 1) % pool.length]];
}

// A third column in the contrast bank supplies the actual wording for
// inflected gaps. Dictionary quizzes still show the base entry.
export function gapContrasts(term: string, round = 0, confusedWith?: number): Contrast[] {
  const pool = pairs.get(term.toLowerCase());
  let chosen = contrastsFor(term, round);
  if (pool && confusedWith !== undefined && pool[confusedWith]) {
    const rest = pool.filter((_, i) => i !== confusedWith);
    chosen = [pool[confusedWith], rest[round % rest.length]];
  }
  return chosen.map((p) => ({ term: p.form || p.term, meaning: p.meaning }));
}

export function orderedChoices(term: string, peers: Contrast[], round: number, kind = 'recall') {
  const key = term.toLowerCase();
  const offset = optionOrder([term, ...peers.map((p) => p.term)], key, kind).indexOf(term);
  const items = optionOrder(
    peers.map((p) => p.term),
    key + '/' + round,
    kind,
  );
  // Avoid training a fixed position, even when the neighboring words change.
  items.splice((offset + round) % (items.length + 1), 0, term);
  return items;
}

export function initials(text: string) {
  return text.replace(/[a-z][a-z'’-]*/gi, (w) => (w.length === 1 ? '·' : w[0] + '…'));
}

export function sameWording(text: string, expected: string) {
  const clean = (s: string) =>
    s
      .replaceAll('’', "'")
      .trim()
      .toLowerCase()
      .replace(/[!?.,，。！？]+$/, '')
      .replace(/\s+/g, ' ');
  return !!clean(expected) && clean(text) === clean(expected);
}

// Retain a bank index, never the learner's submitted text. An independent
// recall clears this extra comparison on the next review.
export function confusionIndex(term: string, answer: string) {
  const index = pairs
    .get(term.toLowerCase())
    ?.findIndex((p) => sameWording(answer, p.term) || (!!p.form && sameWording(answer, p.form)));
  return index !== undefined && index >= 0 ? index : undefined;
}

export function matchingContrast(choice: string, peers: Contrast[]) {
  const near = peers.find((p) => sameWording(choice, p.term));
  return near ? '你选的 ' + near.term + ' 表示“' + near.meaning + '”。' : '';
}
