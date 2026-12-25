import { describe, it, expect } from 'vitest';
import {
  chunksOf,
  currentEdition,
  correctPage,
  focusWord,
  gapText,
  nextEvidence,
  pendingSection,
  quote,
  sameQuote,
  sectionsFor,
  studyItems,
  subjectWords,
  type Course,
  type SourcePage,
} from './course';
import {
  bookPool,
  firstDifference,
  recommendedFocus,
  nearbyWords,
  references,
  scrambled,
} from './exercises';
import { bookFrame, dialogueCue, readingCues, retellingChecks, rowNote } from './guidance';
import { importBook, parseCourse } from './library';
import { suspicious } from './ProofWarnings';
import { validateProof } from './proof';
import { layoutText, needsScan, pageRange, readyPages, textSource } from './source';
const page = (text: string, number = 1): SourcePage => ({ number, text, kind: 'text' });
const train = page(
  'Unit 1 · A new day\nMia: When does the train leave?\nBen: It leaves at 6 p.m. today.\n火车今天下午六点开。\nA. Monday\nB. Friday\nAnswers: 1. B\nChoose the correct answer.\nI ____ at six.',
);
const next = page(
  'I paid $4.50 today. Mr. Ford is here.\nPlease bring the\nblue bag.\nexit 出口\nplatform 站台',
  3,
);
function makeBook(pages = [train, next]): Course {
  const items = studyItems(pages);
  return {
    id: 'course-1',
    version: currentEdition,
    title: 'Example',
    pages,
    updated: 1,
    current: items[0].id,
    records: Object.fromEntries(
      items.map((i) => [i.id, nextEvidence({ focus: 0 }, 'original', 10)]),
    ),
  };
}
const lines = (p: SourcePage) => studyItems([p]).map((i) => quote(p.text, i.line));

describe('proofreading and original-only lessons', () => {
  it('restores only a validated draft for the same original and ordered page range', async () => {
    const first = textSource('test', 'Hello.\n---\nGoodbye.');
    const same = textSource('renamed', 'Hello.\n---\nGoodbye.');
    const other = textSource('test', 'Hello.\n---\nGoodbye!');
    const source = await first.identity();
    expect(source).toBe(await same.identity());
    expect(source).not.toBe(await other.identity());
    const data = {
      type: 'little-by-little-proof',
      version: 1,
      source,
      pages: [
        { ...train, state: 'accepted', image: 'ignored' },
        { number: 2, kind: 'scan', text: '', state: 'waiting', angle: 90 },
      ],
      index: 1,
      language: 'eng',
      title: 'draft',
      force: false,
    };
    expect(validateProof(data, source, 2).pages[0]).not.toHaveProperty('image');
    expect(() => validateProof(data, 'wrong', 2)).toThrow('不属于');
    for (const edit of [
      { state: 'finished' },
      { number: 7 },
      { number: 2 },
      { angle: 45 },
      { text: '' },
    ]) {
      expect(() =>
        validateProof(
          { ...data, pages: [{ ...data.pages[0], ...edit }, data.pages[1]] },
          source,
          2,
        ),
      ).toThrow();
    }
  });
  it('distinguishes text, image and mixed pages, preserving coordinates and hard breaks', async () => {
    const cell = (str: string, x: number, y: number, width: number, hasEOL = false) => ({
      str,
      transform: [1, 0, 0, 1, x, y],
      width,
      height: 11,
      hasEOL,
    });
    expect(
      layoutText([
        cell('Do', 0, 70, 12),
        cell("n't", 12, 70, 9),
        cell('stop.', 26, 70, 15),
        cell('Wait.', 0, 55, 22, true),
        cell('Here.', 0, 55, 8),
      ]),
    ).toBe("Don't stop.\nWait.\nHere.");
    for (const t of [train.text, 'exit 出口', 'Go.', 'A new day']) expect(needsScan(t)).toBe(false);
    for (const t of ['Unit 3', 'Page 18', 'Chapter IV']) expect(needsScan(t)).toBe(true);
    const long = textSource('long', 'A'.repeat(2600) + '. ' + 'working '.repeat(150));
    expect(await long.text(1)).toMatch(/\.$/);
    for (const t of ['', '12', 'abc�def', '第十二章']) expect(needsScan(t)).toBe(true);
    const plain = textSource('Example', 'Text one.\n---\r\nTwo.\fThree.');
    expect(plain.count).toBe(3);
    expect((await plain.text(2)).trim()).toBe('Two.');
    expect(() => textSource('x', ' ')).toThrow();
    expect(() => textSource('x', '\uFFFD')).toThrow();
    expect(pageRange(3, 5, 6)).toEqual([3, 4, 5]);
    for (const n of [
      [0, 1],
      [1, 0],
      [1, 1001],
      [1.5, 4],
      [2, 3000],
    ])
      expect(pageRange(n[0], n[1], 2000)).toEqual([]);
    for (const state of ['check', 'waiting'] as const)
      expect(
        readyPages([
          { ...train, state },
          { ...next, state: 'accepted' },
        ]),
      ).toEqual([]);
    expect(
      readyPages([
        { ...train, state: 'excluded' },
        { ...next, state: 'accepted' },
      ]),
    ).toEqual([next]);
    expect(readyPages([{ ...train, text: '', state: 'accepted' }])).toEqual([]);
    expect(readyPages([{ ...next, text: 'x'.repeat(40001), state: 'accepted' }])).toEqual([]);
  });
  it('keeps exact unambiguous English spans, not answers, speaker labels, instructions or placeholders', () => {
    expect(lines(train)).toEqual(['When does the train leave?', 'It leaves at 6 p.m. today.']);
    expect(lines(next)).toEqual([
      'I paid $4.50 today.',
      'Mr. Ford is here.',
      'Please bring the\nblue bag.',
      'exit',
      'platform',
    ]);
    expect(
      lines(
        page(
          'Mia：When can you come?\nBen：At eight fifteen.\n| like coffee.\nI can’t see the sign.',
        ),
      ),
    ).toEqual(['When can you come?', 'At eight fifteen.', 'I can’t see the sign.']);
    expect(
      lines(
        page(
          '第一章\n请读这段话。\nAnswers: a. yes\nB) Thursday\n1. Choose the best answer.\nA. 10:15\nB. 10:50',
        ),
      ),
    ).toEqual([]);
    expect(lines(page('morning\nplatform\nstation'))).toEqual(['morning', 'platform', 'station']);
    expect(suspicious('ab\n| need fr0m train.')).toEqual([
      expect.objectContaining({ at: 3, value: '|' }),
      expect.objectContaining({ at: 10, value: 'fr0m' }),
    ]);
    const pages = [
      train,
      next,
      page(
        'Unit 2\n' + Array.from({ length: 15 }, (_, n) => 'Here is example ' + n + '.').join(' '),
        4,
      ),
    ];
    const items = studyItems(pages);
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
    expect(items.filter((i) => i.page === 3).every((i) => i.heading.startsWith('Unit 1'))).toBe(
      true,
    );
    expect(items.filter((i) => i.page === 4)).toHaveLength(15);
    for (const block of sectionsFor(pages)) {
      const p = pages.find((p) => p.number === block.page)!;
      expect(block.quotes.length).toBeLessThanOrEqual(4);
      for (const s of block.quotes) expect(quote(p.text, block)).toContain(quote(p.text, s));
    }
  });
  it('keeps time and country abbreviations, and extracts exact glossary headwords without IPA, labels or placeholders', () => {
    const a = page(
      [
        'Unit 1 · Work',
        'Tom: Dr. Reed works at the U.S. office.',
        'I work for a U.K.\nbank.',
        "At 8 p.m. I'll leave.",
        'We leave by 8 p.m. I will call you.',
        'Page 15',
        'Please call [name] before leaving.',
        'New words and expressions',
        'work /wɜːk/ 工作',
        '2. take off /teɪk ɒf/ 起飞',
        'listen v. 听',
        'exit [ˈeksɪt] n. 出口',
        '车票 ticket',
      ].join('\n'),
    );
    const study = studyItems([a]);
    expect(lines(a)).toEqual([
      'Dr. Reed works at the U.S. office.',
      'I work for a U.K.\nbank.',
      "At 8 p.m. I'll leave.",
      'We leave by 8 p.m.',
      'I will call you.',
      'work',
      'take off',
      'listen',
      'exit',
      'ticket',
    ]);
    expect(study.slice(5).map((i) => rowNote(a.text, i.line))).toEqual([
      '工作',
      '起飞',
      '听',
      '出口',
      '车票',
    ]);
    for (const t of [
      'train 火车 bus 巴士',
      'Do you like coffee?\n请回答问题。',
      'train ticket 车票\nTrain leaves.',
    ]) {
      const item = studyItems([page(t)])[0];
      if (t.startsWith('train ticket')) expect(rowNote(t, item.line)).toBe('车票');
      else expect(rowNote(t, item.line)).toBeUndefined();
    }
  });
  it('keeps spaced Chinese cues verbatim and handles blank scan rows between dialogue turns', () => {
    const scan = page(
      'platform 站 台\n车 站 station\nbus 公共 汽车\nMia: Is this the right train?\n\nBen: Yes, it is.\nA: Are you sure?\n请看下一句。\nB: Yes.',
    );
    const items = studyItems([scan]);
    expect(items.slice(0, 3).map((i) => rowNote(scan.text, i.line))).toEqual([
      '站 台',
      '车 站',
      '公共 汽车',
    ]);
    const reply = items.find((i) => quote(scan.text, i.line) === 'Yes, it is.')!;
    expect(dialogueCue(scan.text, reply.line)).toEqual({
      role: 'Ben',
      question: 'Mia: Is this the right train?',
    });
    expect(dialogueCue(scan.text, items.at(-1)!.line)).toBeUndefined();
  });
  it('retains the saved second-edition span when two glossary rows used to share one exercise', () => {
    const scan = page('车 站 station\nbus 公共 汽车');
    const old = studyItems([scan], 2);
    expect(old.map((i) => quote(scan.text, i.line))).toEqual(['station\nbus']);
    const legacy = {
      ...makeBook([scan]),
      version: 2 as const,
      current: old[0].id,
      records: { [old[0].id]: nextEvidence({ focus: 1 }, 'original', 10) },
    };
    expect(parseCourse(legacy)).toEqual(legacy);
    expect(lines(scan)).toEqual(['station', 'bus']);
    expect(() => parseCourse({ ...legacy, version: currentEdition })).toThrow();
  });
  it('never reassigns saved progress when newer segmentation joins a broken abbreviation', () => {
    const raw = page('This is the U.S. office.\nOne more sentence.');
    const old = studyItems([raw], 1);
    expect(old.map((i) => quote(raw.text, i.line))).toEqual([
      'This is the U.S.',
      'office.',
      'One more sentence.',
    ]);
    const legacy = {
      ...makeBook([raw]),
      version: 1 as const,
      current: old[1].id,
      records: { [old[1].id]: nextEvidence({ focus: 0 }, 'self', 10) },
    };
    const opened = parseCourse(legacy);
    expect(opened).toEqual(legacy);
    expect(importBook({ type: 'little-by-little-book', course: legacy }).version).toBe(1);
    expect(lines(raw)).toEqual(['This is the U.S. office.', 'One more sentence.']);
    expect(() => parseCourse({ ...legacy, version: currentEdition })).toThrow();
    const fixed = correctPage(opened, 1, 'Hi. ' + raw.text);
    const idx = studyItems(fixed.pages, fixed.version).find(
      (i) => quote(fixed.pages[0].text, i.line) === 'office.',
    )!.id;
    expect(fixed.records[idx]).toEqual(legacy.records[old[1].id]);
  });
  it('prefers words with the same slot and uses only comparable numbers or function words from this book', () => {
    const p = page(
      'The train leaves at five. The bus leaves at eleven. The ferry leaves at six. We will wait and write again. They can talk to me.',
    );
    const items = studyItems([p]);
    const pool = bookPool([p], items);
    const peers = (word: string, line: string) =>
      nearbyWords(pool, word, line, p.number).map((n) => n.term);
    expect(peers('train', 'The train leaves at five.').sort()).toEqual(['bus', 'ferry']);
    expect(peers('five', 'The train leaves at five.').sort()).toEqual(['eleven', 'six']);
    expect(peers('can', 'They can talk to me.')).toEqual(['will']);
    expect(peers('and', 'We will wait and write again.')).toEqual([]);
  });
  it('picks the most relevant distinct examples even if a glossary or unrelated use came first', () => {
    const pages = [
      page(
        'Vocabulary\ntrain 火车\nbus 公共汽车\nferry 渡轮\nWe took a bus.\nI paid for the ferry.',
      ),
      page(
        'The next station is near the same office.\nThe train leaves at five.\nThe bus leaves at six.\nThe ferry leaves at seven.\nThe bus leaves at eight.',
        2,
      ),
    ];
    const pool = bookPool(pages, studyItems(pages));
    const peers = nearbyWords(pool, 'train', 'The train leaves at five.', 2);
    expect(peers.map((p) => p.term).sort()).toEqual(['bus', 'ferry']);
    expect(peers.every((p) => p.page === 2 && p.line.includes('leaves at'))).toBe(true);
    expect(
      nearbyWords(
        pool.filter((e) => e.term === 'bus'),
        'train',
        'The train leaves at five.',
        2,
      ),
    ).toHaveLength(1);
  });
  it('prioritizes the changing detail and compares minutes with minutes and platforms with platforms', () => {
    const lines = [
      'The train leaves at five.',
      'The bus leaves at six.',
      'The ferry leaves at seven.',
      'It leaves at eight fifteen.',
      'It will leave at eight fifty instead.',
      'Please wait on platform three.',
      'Wait on platform four.',
    ];
    const p = page(lines.join('\n'));
    const pool = bookPool([p], studyItems([p]));
    expect(lines.map((line) => quote(line, recommendedFocus(pool, line)))).toEqual([
      'train',
      'bus',
      'ferry',
      'fifteen',
      'fifty',
      'three',
      'four',
    ]);
    expect(readingCues(lines[4])[0].excerpt).toBe('at eight fifty');
    expect(nearbyWords(pool, 'fifty', lines[4], 1).map((w) => w.term)).toEqual(['fifteen']);
    expect(nearbyWords(pool, 'three', lines[5], 1).map((w) => w.term)).toEqual(['four']);
    const lone = 'It leaves at eight fifteen.';
    expect(quote(lone, recommendedFocus([], lone))).toBe('fifteen');
  });
  it('uses other glossary rows and sentence positions instead of arbitrary similar spellings', () => {
    const p = page(
      [
        'Vocabulary',
        'platform 站台',
        'station 车站',
        'ticket 车票',
        'train 火车',
        'bus 公共汽车',
        'ferry 渡轮',
        'The train leaves at five.',
        'The bus leaves at six.',
        'The ferry leaves at seven.',
        'Please wait on platform four.',
        'We need to buy a ticket.',
        'You can still use the original ticket.',
      ].join('\n'),
    );
    const pool = bookPool([p], studyItems([p]));
    for (const target of ['platform', 'bus', 'train', 'ferry']) {
      const choices = nearbyWords(pool, target, target, 1);
      expect(choices).toHaveLength(2);
      expect(
        choices.every((x) =>
          ['station', 'platform', 'ticket', 'train', 'bus', 'ferry'].includes(x.term),
        ),
      ).toBe(true);
    }
    expect(
      nearbyWords(pool, 'bus', 'bus', 1)
        .map((x) => x.term)
        .sort(),
    ).toEqual(['ferry', 'train']);
    expect(
      nearbyWords(pool, 'platform', 'Please wait on platform four.', 1).map((x) => x.term),
    ).not.toContain('Please');
    expect(
      nearbyWords(pool, 'leaves', 'The ferry leaves at seven.', 1).map((x) => x.term),
    ).not.toContain('platform');
    expect(
      nearbyWords(pool, 'buy', 'We need to buy a ticket.', 1).map((x) => x.term),
    ).not.toContain('bus');
    const isolated = page('Only this.\nPlease sit down.\nThe train leaves at noon.');
    expect(
      nearbyWords(
        bookPool([isolated], studyItems([isolated])),
        'train',
        'The train leaves at noon.',
        1,
      ),
    ).toEqual([]);
  });
  it('uses printed part-of-speech labels, including after pronunciation, when choosing peers', () => {
    const p = page(
      'Vocabulary\nticket /ˈtɪkɪt/ n. 车票\nvisit v. 参观\nstation n. 车站\nquiet adj. 安静的\nbuy vt. 买\ntrain n. 火车',
    );
    const pool = bookPool([p], studyItems([p]));
    expect(
      nearbyWords(pool, 'ticket', 'ticket', 1)
        .map((x) => x.term)
        .sort(),
    ).toEqual(['station', 'train']);
    const verbs = nearbyWords(pool, 'visit', 'visit', 1);
    expect(verbs.map((x) => x.term)).toEqual(['buy']);
    expect(verbs[0].note).toBe('买');
    expect(nearbyWords(pool, 'quiet', 'quiet', 1)).toEqual([]);
  });
  it('shows only verbatim same-word examples and bilingual notes from this book', () => {
    const pages = [
      page('Take the train.\nTraining is fun.'),
      page('Train 火车\nA train leaves.\nA train leaves.\nTrains leave.', 5),
    ];
    const items = studyItems(pages);
    const refs = references(pages, 'train', items[0]);
    expect(refs.map((m) => m.before + m.word + m.after)).toEqual(['Train 火车', 'A train leaves.']);
    expect(refs.every((r) => r.page === 5)).toBe(true);
    expect(references(pages, 'train', items.find((i) => i.page === 5)!)[1].after).toContain('火车');
    expect(references(pages, 'plane', items[0])).toEqual([]);
  });
  it('uses only verified words, hides repetitions and retains case, punctuation and numbers in the source', () => {
    const line = 'Wait, wait by the train at 6:15.';
    expect(gapText(line, subjectWords(line)[0])).toBe('______, ______ by the train at 6:15.');
    expect(quote(line, focusWord(line))).toBe('train');
    const pool = bookPool([train, next], studyItems([train, next]));
    const peers = nearbyWords(pool, 'train', line, 1);
    expect(peers).toHaveLength(2);
    for (const p of peers) {
      expect(p.line).toContain(p.term);
      expect([train, next].find((i) => i.number === p.page)?.text).toContain(p.line);
      expect(subjectWords(line).map((s) => quote(line, s).toLowerCase())).not.toContain(
        p.term.toLowerCase(),
      );
    }
    expect(nearbyWords([], 'train', line, 1)).toEqual([]);
    expect(sameQuote("It isn't\n open!", 'It isn’t open.')).toBe(true);
    for (const wrong of ['It is open.', "It isn't open now.", 'It isnt open.'])
      expect(sameQuote(wrong, "It isn't open.")).toBe(false);
    expect(sameQuote('Meet at 6:51.', 'Meet at 6:15.')).toBe(false);
    expect(firstDifference('Meet at 6:51.', 'Meet at 6:15.')).toBe(4);
    const chunks = chunksOf(line);
    expect(chunks.join(' ')).toBe(line);
    const shuffled = scrambled(chunks, 'sample');
    expect(shuffled.map((i) => chunks[i])).not.toEqual(chunks);
    expect([...shuffled].sort()).toEqual(chunks.map((_, i) => i));
  });
  it('coaches on literal cues and explicit dialogue turns without grading a paraphrase', () => {
    const item = studyItems([train])[1];
    expect(dialogueCue(train.text, item.line)).toEqual({
      role: 'Ben',
      question: 'Mia: When does the train leave?',
    });
    expect(dialogueCue(next.text, studyItems([next])[0].line)).toBeUndefined();
    const line = 'We might not leave until 6:15.';
    const clues = readingCues(line);
    expect(clues.map((c) => c.label)).toEqual(['否定与范围', '条件与边界', '语气']);
    for (const c of clues) expect(line).toContain(c.excerpt);
    expect(readingCues('It leaves at eight fifteen.')[0].excerpt).toBe('at eight fifteen');
    expect(bookFrame('We can leave now.', { start: 7, end: 12 })).toBe('We ___ leave ___.');
    expect(bookFrame('Go!', { start: 0, end: 2 })).toBeUndefined();
    expect(retellingChecks(line, 'We depart at 6:50.')).toHaveLength(2);
    expect(retellingChecks(line, '')).toEqual([]);
    expect(retellingChecks('It leaves at eight fifteen.', 'At eight fifty.')[0]).toContain('数字');
    expect(retellingChecks('From 2 to 3.', 'From 3 to 2.')[0]).toContain('顺序');
    expect(retellingChecks('Take two tickets.', 'Could I have TWO tickets?')).toEqual([]);
    expect(retellingChecks('Not on Tuesday.', 'I can’t go then.')).toEqual([]);
  });
  it('protects progress, keeps a short review due, and only transfers unique identical quotations on correction', () => {
    const helped = nextEvidence({ focus: 1, pending: true }, 'self', 5);
    expect(helped).toMatchObject({ result: 'supported', interval: 0, retold: true, next: 600005 });
    const early = nextEvidence(helped, 'original', 100);
    expect(early).toMatchObject({ next: 600005, interval: 0 });
    let e = early;
    for (const interval of [1, 3, 7, 14, 14]) {
      e = nextEvidence(e, 'original', e.next);
      expect(e.interval).toBe(interval);
    }
    expect(nextEvidence(e, 'again', e.next).interval).toBe(0);
    const raw = page('Hello. Today we leave. Yes. Yes.');
    const c = makeBook([raw, next]);
    const fixed = correctPage(c, 1, 'Goodbye. Today we leave. Yes.');
    expect(Object.keys(fixed.records).length).toBe(lines(next).length + 1);
    const all = studyItems(fixed.pages);
    expect(fixed.records[all[1].id]).toEqual(c.records[studyItems(c.pages)[1].id]);
    expect(pendingSection(fixed, all, 11).recommended).toBe(all[0]);
    expect(pendingSection(fixed, all, 100000000).due).toHaveLength(lines(next).length + 1);
    expect(() => correctPage(c, 1, '')).toThrow();
    expect(() => correctPage(makeBook([train]), 1, '目录')).toThrow();
  });
  it('validates the isolated backup and discards unknown fields and orphaned progress', () => {
    const c = makeBook();
    const imported = importBook({
      type: 'little-by-little-book',
      course: { ...c, raw: 'ignored', pages: [{ ...train, image: 'ignored' }, next] },
    });
    expect(imported.id).not.toEqual(c.id);
    expect(imported.pages).toEqual(c.pages);
    expect(imported.records).toEqual(c.records);
    expect(imported).not.toHaveProperty('raw');
    expect(() => importBook({ course: c })).toThrow();
    for (const change of [
      { version: 4 },
      { current: 'unknown' },
      { pages: [train, train] },
      { records: { missing: { focus: 1 } } },
      { records: { [c.current]: { focus: 888 } } },
      { records: { [c.current]: { focus: 0, interval: 5 } } },
      { pages: [{ ...train, confidence: 140 }] },
    ])
      expect(() => parseCourse({ ...c, ...change })).toThrow();
  });
});
