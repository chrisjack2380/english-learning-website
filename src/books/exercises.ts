import { english, quote, subjectWords, type StudyItem, type SourcePage } from './course';
import { optionOrder } from '../option-order';

export type Neighbor = { term: string; page: number; line: string };
export function bookPool(pages: SourcePage[], items: StudyItem[]) {
  const byPage = new Map(pages.map((p) => [p.number, p.text]));
  const vocabulary = new Map<string, Neighbor>();
  // One source example per spelling, with case and provenance intact.
  for (const item of items) {
    const line = quote(byPage.get(item.page)!, item.line);
    for (const span of subjectWords(line)) {
      const term = quote(line, span);
      const key = term.toLowerCase();
      if (!vocabulary.has(key)) vocabulary.set(key, { term, page: item.page, line });
    }
  }
  return [...vocabulary.values()];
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

export function nearbyWords(pool: Neighbor[], target: string, line: string, page: number) {
  const present = new Set(subjectWords(line).map((w) => quote(line, w).toLowerCase()));
  const key = target.toLowerCase();
  const stem = key.slice(0, 2);
  const tail = key.slice(-2);
  const choices: { rank: number; word: Neighbor }[] = [];
  for (const item of pool) {
    const word = item.term.toLowerCase();
    if (present.has(word) || word.length < 2 || Math.abs(word.length - key.length) > 3) continue;
    const rank =
      Number(word.endsWith(tail)) * 5 +
      Number(word.startsWith(stem)) * 4 +
      Number(key.endsWith('s') === word.endsWith('s')) * 2 +
      Number(item.page === page) * 2 -
      Math.abs(word.length - key.length);
    if (!choices[1] || choices[1].rank < rank) {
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
