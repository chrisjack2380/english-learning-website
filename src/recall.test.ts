import { describe, it, expect } from 'vitest';
import { knowledgeEntries, lookupKnowledge } from './knowledge';
import { freshKnowledge, recordKnowledge, parseKnowledge, dueWordIds } from './knowledge-learning';
import { lifeJourneys } from './life-content';
import { officeLab } from './office-lab';
import { lessons, scenes, sceneForLesson } from './content';
import { communicationScenes } from './advanced-content';
import { basicJourney, communicationJourney } from './journey-adapters';
import { sentenceFrame } from './components/SentenceFrame';
import { contextRecall } from './context-practice';
import {
  contrastsFor,
  gapContrasts,
  orderedChoices,
  sameWording,
  initials,
  recallRound,
} from './recall';
import { dictionaryEntry, phraseAt, wordPattern } from './dictionary';
import frames from './response-frames.json' with { type: 'json' };
import { transferFor } from './components/TransferPractice';
import clips from './audio-manifest.json' with { type: 'json' };

const journeys = [...lifeJourneys, officeLab];
const englishLines = knowledgeEntries.flatMap((e) => [e.term, e.example, ...e.collocations]);
const bookOfWords = (lines: (string | undefined)[]) =>
  new Set(
    lines.flatMap(
      (line) => (line || '').toLowerCase().replaceAll('’', "'").match(wordPattern) || [],
    ),
  );
describe('input first, then retrieval', () => {
  it('supports a distinct practical transfer after each scene without changing its objective', () => {
    for (const j of journeys)
      for (const stage of j.stages) {
        const task = transferFor(stage)!;
        expect(task, stage.id).toBeDefined();
        expect(task.model).not.toBe(stage.output.answer);
        expect(task.hints).toHaveLength(3);
        expect(task.hints[2]).toBe(task.model);
        expect(task.hints[1]).not.toContain(task.model);
        if (stage.id === 'leave-home') continue;
        for (const line of [task.model, task.line]) {
          expect(JSON.stringify(stage), stage.id).toContain(line);
          expect(Object.hasOwn(clips, line), line).toBe(true);
        }
      }
  });
  it('covers the fixed teaching corpus, including inflections and contrast vocabulary', () => {
    const texts: (string | undefined)[] = [...englishLines];
    for (const j of journeys)
      for (const s of j.stages)
        texts.push(
          s.intro,
          s.listening.line,
          s.output.prompt,
          s.output.answer,
          s.output.reply,
          ...s.expressions.map((a) => a[0]),
          ...s.words.map((w) => w[3]),
        );
    for (const s of communicationScenes)
      texts.push(
        ...s.expressions.flatMap((e) => [e.basic, e.natural, e.fluent]),
        ...s.turns.flatMap((t) => [t.line, t.sample]),
        ...s.vocabulary.map((v) => v.en),
        s.listening.line,
      );
    for (const s of scenes)
      texts.push(...s.turns.flatMap((t) => [t.line, t.sample]), ...s.expressions.map((e) => e.en));
    for (const l of lessons) texts.push(...l.questions.map((q) => q.english), l.review.english);
    expect(bookOfWords(texts).size).toBeGreaterThanOrEqual(1268);
    for (const e of knowledgeEntries)
      texts.push(
        ...e.aliases,
        ...[0, 2].flatMap((i) =>
          [...contrastsFor(e.term, i), ...gapContrasts(e.term, i)].map((p) => p.term),
        ),
      );
    const unknown = [...bookOfWords(texts)].filter((w) => !dictionaryEntry(w).meaning);
    expect(unknown).toEqual([]);
  });
  it('resolves a contiguous phrase at the click, keeps context separate and does not guess', () => {
    expect(dictionaryEntry('You’re').meaning).toContain('你');
    expect(dictionaryEntry('meetings').lemma).toBe('meeting');
    expect(dictionaryEntry('ordered').entry?.term).toBe('order');
    expect(dictionaryEntry('order').meaning).toContain('顺序');
    expect(dictionaryEntry('check in').meaning).toContain('值机');
    expect(dictionaryEntry('check in').entry?.zh).toContain('入住');
    const line = 'Check before you check in.';
    expect(phraseAt(line, 0)).toBeUndefined();
    expect(phraseAt(line, line.lastIndexOf('check'))?.phrase).toBe('check in');
    expect(phraseAt(line, line.lastIndexOf('in'))?.phrase).toBe('check in');
    expect(phraseAt('Check, in your room', 0)).toBeUndefined();
    expect(phraseAt('I woke up early.', 2)?.lemma).toBe('wake up');
    expect(dictionaryEntry('business').lemma).toBe('business');
    for (const term of ['constructor', '__proto__', 'zxqvvling', 'xyzzies'])
      expect(dictionaryEntry(term).meaning).toBeUndefined();
  });
  it('rotates three distinct authored peers and all three answer positions while hiding the original', () => {
    for (const e of knowledgeEntries) {
      const q = contextRecall(e, []);
      expect((q.line + q.clue).toLowerCase(), e.term).not.toContain(e.term.toLowerCase());
      const choices = [0, 1, 2].map((n) => {
        const peers = gapContrasts(e.term, n);
        expect(
          contrastsFor(e.term, n).every((p) => !!p.form === (q.form !== e.term)),
          e.term,
        ).toBe(true);
        expect(peers, e.id).toHaveLength(2);
        expect(new Set([e.zh, ...peers.map((p) => p.meaning)]).size, e.term).toBe(3);
        for (const p of peers) {
          expect(p.term && p.meaning, e.term).toBeTruthy();
          expect(sameWording(p.term, q.form) || sameWording(p.term, e.term), e.term).toBe(false);
        }
        const opts = orderedChoices(q.form, peers, n, 'word-review');
        expect(orderedChoices(q.form, peers, n, 'word-review')).toEqual(opts);
        return opts;
      });
      expect(new Set(choices.flatMap((o) => o)).size, e.id).toBe(4);
      expect(choices.map((o) => o.indexOf(q.form)).sort(), e.term).toEqual([0, 1, 2]);
    }
    const wake = lookupKnowledge('wake up')!;
    expect(contrastsFor(wake.term).map((p) => p.term)).toContain('get up');
    expect(contextRecall({ ...wake, example: 'Wake up when I wake up.' }, []).line).toBe(
      '________ when I ________.',
    );
    expect(contextRecall(lookupKnowledge('miss the train')!, []).form).toBe('missed the train');
    expect(gapContrasts('miss the train').map((p) => p.term)).toEqual([
      'caught the train',
      'took the wrong train',
    ]);
    expect(sameWording("I'm   Lin.", 'I’m Lin')).toBe(true);
    expect(initials('I need a ride')).toBe('· n… · r…');
  });
  it('offers complete but optional sentence frames and three cloze options throughout the default course', () => {
    const all = [
      ...journeys,
      ...lessons.filter((l) => !l.track).map((l) => basicJourney(sceneForLesson(l.id), l.id)),
      ...communicationScenes.flatMap((s) => [
        communicationJourney(s, s.id),
        communicationJourney(s, s.id + '-c1'),
      ]),
    ];
    for (const scene of scenes)
      for (const t of scene.turns) expect(new Set(t.options).size, scene.id).toBe(3);
    const studied = new Set<string>();
    for (const j of all)
      for (const stage of j.stages) {
        const sample = stage.output.answer;
        const frame = sentenceFrame(sample)!;
        expect(frame.missing, stage.id).toBeTruthy();
        expect(frame.before + frame.missing + frame.after).toBe(sample);
        expect(frame.before + frame.after).not.toContain(sample);
        studied.add(sample);
        const word = stage.cloze.answer;
        expect(new Set([word, ...contrastsFor(word).map((p) => p.term)]).size, word).toBe(3);
      }
    expect(Object.keys(frames).length).toBeGreaterThanOrEqual(50);
    for (const [sample, [part]] of Object.entries(frames)) {
      expect(studied.has(sample), sample).toBe(true);
      expect(sample).toContain(part);
    }
  });
  it('revisits the actual confusion without storing a free-text answer, then clears it on independent recall', () => {
    const entry = lookupKnowledge('miss the train')!;
    const id = entry.id;
    const miss = parseKnowledge(
      recordKnowledge(freshKnowledge(), id, 'miss', 'Caught the train.', 12),
    );
    expect(miss.records[id].confusedWith).toBe(0);
    expect(gapContrasts(entry.term, 1, miss.records[id].confusedWith).map((p) => p.term)).toEqual([
      'caught the train',
      'missed the stop',
    ]);
    const later = recordKnowledge(miss, id, 'miss', 'private freeform', 20);
    expect(JSON.stringify(later)).not.toContain('private freeform');
    const selected = recordKnowledge(later, id, 'select', '', 100);
    expect(selected.records[id].confusedWith).toBe(0);
    expect(
      recordKnowledge(selected, id, 'recall', '', 700000).records[id].confusedWith,
    ).toBeUndefined();
    expect(() =>
      parseKnowledge({ ...miss, records: { [id]: { ...miss.records[id], confusedWith: 3 } } }),
    ).toThrow();
  });
  it('retains help over a refresh and keeps selections, independent answers and errors separate', () => {
    const id = lookupKnowledge('wake up')!.id;
    const now = 1_800_000_000_000;
    const old = recordKnowledge(freshKnowledge(), id, 'recognize', '', now);
    const hinted = parseKnowledge(recordKnowledge(old, id, 'hint'));
    const helped = recordKnowledge(hinted, id, 'recall', '', now + 1);
    expect(helped.records[id]).toMatchObject({
      recognitions: 1,
      assisted: 1,
      interval: 0,
      due: now + 600001,
    });
    expect(helped.records[id].recalls).toBeUndefined();
    const selected = recordKnowledge(helped, id, 'select', '', now + 200);
    const r = selected.records[id];
    expect(r).toMatchObject({ recognitions: 1, assisted: 2, selections: 1, due: now + 600001 });
    expect(r.lapses).toBeUndefined();
    expect(r.pendingHint).toBeUndefined();
    expect(dueWordIds(selected, r.due - 1)).toEqual([]);
    expect(dueWordIds(selected, r.due)).toEqual([id]);
    const next = parseKnowledge(recordKnowledge(selected, id, 'recall', '', r.due));
    expect(next.records[id]).toMatchObject({
      recognitions: 2,
      recalls: 1,
      interval: 1,
      selections: 1,
    });
    expect(recallRound(next.records[id])).toBe(4);
    expect(() => parseKnowledge({ ...next, records: { [id]: { ...r, recalls: -1 } } })).toThrow();
  });
});
