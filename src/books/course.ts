export const maxPageLength = 40_000;
export const maxBookLength = 3_000_000;
export const maxPages = 1000;
export type PageKind = 'pdf' | 'scan' | 'text' | 'manual';
export type SourcePage = {
  number: number;
  text: string;
  kind: PageKind;
  confidence?: number;
};
export type Segment = { start: number; end: number };
export type Section = Segment & {
  id: string;
  page: number;
  heading: string;
  quotes: Segment[];
};
export type Evidence = {
  focus: number;
  /** A peek persists across reloads and cannot promote a review. */
  pending?: boolean;
  retold?: boolean;
  completed?: number;
  next?: number;
  interval?: number;
  result?: 'original' | 'supported' | 'self' | 'again';
};
// The assignment IDs are offsets in a confirmed page. Pin segmentation to
// the saved edition so changing a rule cannot silently reassign progress.
export const currentEdition = 3;
export type Course = {
  version: 1 | 2 | typeof currentEdition;
  id: string;
  title: string;
  pages: SourcePage[];
  records: Record<string, Evidence>;
  current: string;
  updated: number;
};

export const quote = (text: string, part: Segment) => text.slice(part.start, part.end);
export const english = /[A-Za-z]+(?:['’-][A-Za-z]+)*/g;
export function sameQuote(input: string, source: string) {
  // Normalise layout/case and only the last sentence mark. Keep digits,
  // negation, apostrophes and internal punctuation in literal answers.
  const normalize = (s: string) =>
    s
      .replaceAll('’', "'")
      .trim()
      .replace(/[.!?。！？]$/, '')
      .trimEnd()
      .replace(/\s+/g, ' ')
      .toLowerCase();
  return !!normalize(source) && normalize(input) === normalize(source);
}

function trimRange(text: string, start: number, end: number) {
  while (start < end && /\s/.test(text[start])) start++;
  while (end > start && /\s/.test(text[end - 1])) end--;
  return { start, end };
}
const headingPattern =
  /^(?:(?:lesson|unit|chapter|section|part|module|dialogue|exercise|reading|conversation)(?:\s+(?:[0-9]{1,4}[a-z]?|[a-z]|[ivx]+|one|two|three|four|five|six|seven|eight|nine|ten)\b|\s*[:：]|$)|第\s*.{1,8}(?:章|课|节|单元))/i;
const isHeading = (line: string) =>
  line.length <= 100 && headingPattern.test(line) && !/[?!.]$/.test(line);
const speaker = /^(?:[A-Za-z]{1,20}|[A-Za-z]+ [A-Za-z]+)\s*[:：]\s*/;
const optionOrKey =
  /^(?:\(?[a-d][.)]\s+|(?:answer\s*key|answers?|solutions?|keys?)\s*[:：]|(?:keys?|answers?|answer key|solutions?)$)/i;
const quizInstruction =
  /^(?:(?:choose|select|underline|circle|complete|fill in|listen to|match|translate|rewrite|answer|read)\b.*(?:best|questions?|answer|sentence|blanks?|passage|correct|following|dialogue|words?|phrases?)\b|(?:[A-Da-d][.)]\s)|.*_{2,})/i;
const endMark = /[.?!。！？][”"’')\]]*$/;

// In a bilingual word list, practise the headword and leave phonetics,
// part of speech and definitions in the confirmed page.
const wordListHeading =
  /^(?:(?:new words(?: and (?:expressions|phrases))?|vocabulary(?: list)?|word list|glossary|key words|useful expressions|phrases and expressions)\s*[:：]?|page\s+\d+(?:\s+of\s+\d+)?)$/i;
const dictionaryLine =
  /^(?:\d{1,3}[.)]\s+)?([a-z]+(?:['’-][a-z]+)*(?:[ \t]+[a-z]+(?:['’-][a-z]+)*){0,5})[ \t]*(?=\/[^/\n]{1,90}\/|\[[^\]\n]{1,90}\]|[ \t]+\(?(?:n|v|vi|vt|adj|adv|prep|pron|conj|det|aux|interj|num|phr)\.\)?(?:\s|[\u3400-\u9fff]|$))/i;
function dictionarySpan(line: string) {
  const match = line.match(dictionaryLine);
  if (!match) return;
  const tail = line.slice(match[0].length).trimStart();
  if (
    /^[\/\[]/.test(tail) &&
    !/[\u3400-\u9fff\u0250-\u02ff]/u.test(tail) &&
    !/^(?:\[[^\]]+\]|\/[^/]+\/)\s*(?:$|[a-z]{1,6}\.)/i.test(tail)
  )
    return;
  const start = line.indexOf(match[1]);
  return { start, end: start + match[1].length };
}
function insideAbbreviation(before: string, after: string) {
  // Later in the line an abbreviation may close a sentence. Keep the
  // stop unless the next word clearly continues it.
  if (/\b(?:[A-Z]\.){2,}$/.test(before) && /^\s+(?:[a-z]|\d)/.test(after)) return true;
  if (
    /^(?:at|by|before|after|from|until|around)\s+\d{1,2}(?::\d{2})?\s*[ap]\.m\.$/i.test(before) &&
    /^\s+[A-Za-z]/.test(after)
  )
    return true;
  return false;
}

// Build ranges into the *confirmed page*. No reconstructed English, inferred
// answer key, or dictionary meaning is ever inserted into a course.
function quoteRanges(text: string, range: Segment, edition: Course['version']): Segment[] {
  const output: Segment[] = [];
  const part = quote(text, range);
  const flush = (a: number, b: number) => {
    if (b <= a) return;
    let segment = trimRange(text, range.start + a, range.start + b);
    const original = quote(text, segment);
    const prefix = original.match(speaker)?.[0] || original.match(/^\s*\d{1,3}[.)]\s+/)?.[0];
    if (prefix) segment = trimRange(text, segment.start + prefix.length, segment.end);
    const sentence = quote(text, segment);
    if (
      !sentence ||
      isHeading(sentence) ||
      optionOrKey.test(original) ||
      quizInstruction.test(sentence) ||
      /https?:\/\/|www\.|\S+@\S+|[=<>|�\u0000-\u0008]|\.\.\.\./i.test(sentence)
    )
      return;
    const tokens = [...sentence.matchAll(english)];
    if (!tokens.length || sentence.length > 800 || tokens.some((t) => t[0].length > 32)) return;
    if (tokens.length === 1 && tokens[0][0].length < 2) return;
    // Short entries (e.g. bilingual glossaries) are usable too. Split long
    // passages only on spaces, keeping the original delimiters in the source.
    for (let n = 0; n < tokens.length; n += 22) {
      const next = n + 22;
      const start = n ? segment.start + tokens[n].index : segment.start;
      const end = next < tokens.length ? segment.start + tokens[next].index : segment.end;
      const span = trimRange(text, start, end);
      if (quote(text, span).match(/[A-Za-z]{2}/)) output.push(span);
    }
  };
  let start = 0;
  for (let i = 0; i < part.length; i++) {
    if (i === 0 || part[i - 1] === '\n') {
      const lineEnd = part.indexOf('\n', i);
      const end = lineEnd < 0 ? part.length : lineEnd;
      const value = part.slice(i, end).trim();
      if (edition >= 2) {
        const placeholder =
          /\[(?:name|place|number|date|time|verb|noun|adjective|answer|your [a-z]+)\]/i.test(value);
        const headword = !placeholder && dictionarySpan(value);
        if (headword || wordListHeading.test(value) || placeholder) {
          flush(start, i);
          if (headword) {
            const base = i + part.slice(i, end).indexOf(value);
            flush(base + headword.start, base + headword.end);
          }
          i = end;
          start = i + 1;
          continue;
        }
      }
      if (
        optionOrKey.test(value) ||
        quizInstruction.test(value.replace(/^\d+[.)]\s+/u, '')) ||
        isHeading(value) ||
        (/^[\s\d.()a-d,:;-]+$/i.test(value) && /\d+[.)]/.test(value))
      ) {
        flush(start, i);
        i = end;
        start = i + 1;
        continue;
      }
    }
    const ch = part[i];
    if (ch === '：' && speaker.test(part.slice(start, i + 1).trimStart())) continue;
    if (/[\u3400-\u9fff。！？；：，、《》【】（）]/u.test(ch)) {
      flush(start, i);
      start = i + 1;
      continue;
    }
    if (ch === '\n') {
      const before = part.slice(Math.max(start, i - 160), i).trim();
      const after = part
        .slice(i + 1, i + 110)
        .split('\n')[0]
        .trim();
      if (edition >= 2 && insideAbbreviation(before, ' ' + after)) continue;
      if (
        !before ||
        !after ||
        // In mixed-order glossaries the Chinese can precede the headword.
        // Keep "车 站 station" separate from the next "bus 公共汽车".
        (edition >= 3 &&
          (/[\u3400-\u9fff]/u.test(part.slice(part.lastIndexOf('\n', i - 1) + 1, i)) ||
            (/^[a-z'’-]+$/i.test(before) && /^[a-z'’-]+\s*[\u3400-\u9fff]/i.test(after)))) ||
        isHeading(before) ||
        isHeading(after) ||
        speaker.test(after) ||
        /^\d+[.)]/.test(after) ||
        (/^[a-z'-]+$/i.test(before) && /^[a-z'-]+$/i.test(after)) ||
        endMark.test(before) ||
        quizInstruction.test(before) ||
        (/^[A-Z]/.test(after) && before.split(/\s+/).length < 6)
      ) {
        flush(start, i);
        start = i + 1;
      }
      continue;
    }
    if (/[?!\.]/.test(ch)) {
      if (
        ch === '.' &&
        (/\d/.test(part[i + 1] || '') ||
          (edition >= 2 &&
            insideAbbreviation(
              part.slice(Math.max(start, i - 64), i + 1).trimStart(),
              part.slice(i + 1, i + 45),
            )) ||
          (/\b[ap]\.m\.$/i.test(part.slice(Math.max(start, i - 5), i + 1)) &&
            /^\s+[a-z]/.test(part.slice(i + 1, i + 65))) ||
          /(?:\b(?:mr|mrs|ms|dr|prof|st|vs|etc)|[ei]\.[eg])\.$/i.test(
            part.slice(Math.max(start, i - 8), i + 1),
          ) ||
          /^\d{1,3}\.$/.test(part.slice(start, i + 1).trim()))
      )
        continue;
      while (i + 1 < part.length && /[.!?”"’')\]]/.test(part[i + 1])) i++;
      if (i + 1 === part.length || /[\s\u3400-\u9fff]/u.test(part[i + 1])) {
        flush(start, i + 1);
        start = i + 1;
      }
    }
  }
  flush(start, part.length);
  return output;
}

export function sectionsFor(
  pages: SourcePage[],
  edition: Course['version'] = currentEdition,
): Section[] {
  const sections: Section[] = [];
  let heading = '';
  for (const { text, number: page } of pages) {
    const blocks = [...text.matchAll(/[^\n]+/g)]
      .map((m) => trimRange(text, m.index, m.index + m[0].length))
      .filter((r) => r.end > r.start);
    let start = 0;
    function section(end: number) {
      const range = trimRange(text, start, end);
      start = end;
      if (range.start === range.end) return;
      const quotes = quoteRanges(text, range, edition);
      // Keep study units small. The whole source page remains available,
      // including Chinese notes and lines that did not become exercises.
      if (!quotes.length) {
        sections.push({ ...range, page, heading, id: page + '-' + range.start, quotes: [] });
        return;
      }
      let from = range.start;
      for (let i = 0; i < quotes.length; i += 4) {
        const to = quotes[i + 4]?.start ?? range.end;
        const piece = trimRange(text, from, to);
        sections.push({
          ...piece,
          page,
          heading,
          id: page + '-' + piece.start,
          quotes: quotes.slice(i, i + 4),
        });
        from = to;
      }
    }
    for (const line of blocks) {
      const value = quote(text, line);
      if (isHeading(value)) {
        section(line.start);
        heading = value;
      }
      if (line.end - start > 1250 && line.start > start) section(line.start);
      // Bound pathological one-line inputs without ever dropping a character.
      while (line.end - start > 2400) {
        const space = text.lastIndexOf(' ', start + 1800);
        section(space > start + 1000 ? space : start + 1800);
      }
    }
    section(text.length);
  }
  return sections;
}

export function subjectWords(line: string) {
  return [...line.matchAll(english)].map((m) => ({ start: m.index, end: m.index + m[0].length }));
}
const little =
  /^(?:a|an|and|of|the|is|it|in|on|at|my|our|i|are|you|to|do|did|am|we|this|your|that|he|she|they|be|has|have|had|would|could|will|for|with)$/i;
export function focusWord(line: string, round = 0) {
  const words = subjectWords(line);
  const ranked = words
    .filter((r) => !little.test(quote(line, r)))
    .sort((a, b) => b.end - b.start - (a.end - a.start));
  const pool = ranked.length ? ranked : words;
  return pool[round % pool.length] || { start: 0, end: line.length };
}
export function gapText(line: string, focus: Segment) {
  const word = quote(line, focus);
  return line.replace(english, (w) => (w.toLowerCase() === word.toLowerCase() ? '______' : w));
}

export function chunksOf(line: string) {
  const pieces = line.match(/\S+/g) || [];
  if (pieces.length <= 4) return pieces;
  const groups: string[] = [];
  let buffer: string[] = [];
  for (let i = 0; i < pieces.length; i++) {
    const word = pieces[i];
    if (
      buffer.length >= 2 &&
      /^(?:but|until|when|with|because|after|before|since|at|for|to|in|on|and|if|from)$/i.test(
        word,
      ) &&
      pieces.length - i >= 2
    ) {
      groups.push(buffer.join(' '));
      buffer = [];
    }
    buffer.push(word);
    if (
      (/[;,:!?]$/.test(word) || buffer.length >= Math.max(2, Math.ceil(pieces.length / 5))) &&
      pieces.length - i !== 2
    ) {
      groups.push(buffer.join(' '));
      buffer = [];
    }
  }
  if (buffer.length) groups.push(buffer.join(' '));
  return groups;
}

export function nextEvidence(
  previous: Evidence,
  mode: NonNullable<Evidence['result']>,
  now = Date.now(),
): Evidence {
  const last = previous.interval || 0;
  const result = mode !== 'again' && previous.pending ? 'supported' : mode;
  const interval =
    result === 'again' || result === 'supported'
      ? 0
      : result === 'self'
        ? 1
        : last === 0
          ? 1
          : last === 1
            ? 3
            : last === 3
              ? 7
              : 14;
  const next = now + (interval ? interval * 86400000 : 600000);
  // Practising early does not silently advance an existing due date.
  const early = previous.next !== undefined && previous.next > now;
  return {
    result,
    focus: previous.focus,
    completed: now,
    ...(mode === 'self' ? { retold: true } : {}),
    interval: early && previous.next! <= next ? last : interval,
    next: early ? Math.min(next, previous.next!) : next,
  };
}
export type StudyItem = Omit<Section, 'quotes'> & { line: Segment };
export function studyItems(
  pages: SourcePage[],
  edition: Course['version'] = currentEdition,
): StudyItem[] {
  return sectionsFor(pages, edition).flatMap(({ quotes, ...section }) =>
    quotes.map((line) => ({ ...section, id: section.page + '-' + line.start, line })),
  );
}
export function pendingSection(course: Course, sections: StudyItem[], now = Date.now()) {
  const due = sections
    .filter((s) => (course.records[s.id]?.next ?? Infinity) <= now)
    .sort((a, b) => course.records[a.id].next! - course.records[b.id].next!);
  const unfinished = sections.filter((s) => !course.records[s.id]?.completed);
  return {
    due,
    unfinished,
    recommended:
      due[0] || unfinished.find((s) => s.id === course.current) || unfinished[0] || sections[0],
  };
}

export function correctPage(book: Course, number: number, corrected: string) {
  const original = book.pages.find((p) => p.number === number);
  if (!original || !corrected.trim() || corrected.length > maxPageLength)
    throw Error('请保留本页内容，最多四万字符。');
  if (original.text === corrected) return book;
  const pages = book.pages.map(
    (p): SourcePage => (p.number === number ? { number, text: corrected, kind: 'manual' } : p),
  );
  if (pages.reduce((n, p) => n + p.text.length, 0) > maxBookLength)
    throw Error('校对稿超过 300 万字符。');
  const items = studyItems(pages, book.version);
  if (!items.length) throw Error('课程需保留至少一处可练习的英文原文。');
  // Keys are source offsets. Reuse evidence on this page only for exact,
  // unique matches. Never attach a prior completion to a changed sentence.
  function unique(text: string, lines: StudyItem[]) {
    const ids = new Map<string, string>();
    for (const item of lines) {
      const value = quote(text, item.line);
      ids.set(value, ids.has(value) ? '' : item.id);
    }
    return ids;
  }
  const old = unique(original.text, studyItems([original], book.version));
  const next = unique(
    corrected,
    items.filter((i) => i.page === number),
  );
  const records = Object.fromEntries(
    Object.entries(book.records).filter(([key]) => !key.startsWith(number + '-')),
  );
  for (const [line, key] of next) {
    const before = old.get(line);
    if (key && before && book.records[before]) records[key] = book.records[before];
  }
  const current =
    items.find((i) => i.page === number && !records[i.id]?.completed) ||
    items.find((i) => i.id === book.current) ||
    items[0];
  return { ...book, pages, records, current: current.id };
}
