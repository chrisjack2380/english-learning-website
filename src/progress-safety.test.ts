import { afterEach, describe, expect, it, vi } from 'vitest';
import { stageRecallTerms } from './context-practice';
import {
  freshStage,
  isStageUnlocked,
  journeyPlan,
  patchStage,
  practiceResponse,
  dueResponses,
  restartStage,
  stageAttempt,
  type StageProgress,
} from './journey-learning';
import { lifeJourneys } from './life-content';
import { dueWordIds, freshKnowledge, parseKnowledge, recordKnowledge } from './knowledge-learning';
import {
  finishLesson,
  finishScene,
  freshState,
  loadProgress,
  parseState,
  reviewSkill,
  saveProgress,
} from './learning';

const now = 1700000000000;
const [journey] = lifeJourneys;
const [first, second, third] = journey.stages;
function complete(stage = first): StageProgress {
  return {
    ...freshStage(),
    learningVersion: 2,
    phase: 6,
    completed: true,
    listening: true,
    imitated: true,
    cloze: true,
    output: true,
    seen: stage.words.map(([word]) => word),
    recognized: stageRecallTerms(stage),
    hinted: [stageRecallTerms(stage)[0]],
    outputText: 'My first answer.',
    outputHinted: true,
    outputMode: 'reviewed',
    at: now,
  };
}
function restore(stages: Record<string, StageProgress>, stage = 0) {
  return parseState(
    JSON.stringify({
      ...freshState(),
      journeys: { [journey.id]: { stage, stages, at: now } },
    }),
  ).journeys![journey.id];
}

describe('stage history, replay and optional transfer', () => {
  it('targets a previously supported response separately without overwriting the original lesson', () => {
    const stage = patchStage(undefined, { ...complete(), outputMode: 'supported' }, now);
    const records = { commute: { stage: 0, at: now, stages: { [first.id]: stage } } };
    const at = now + 600000;
    expect(dueResponses(records, at - 1)).toHaveLength(0);
    expect(dueResponses(records, at)).toHaveLength(1);
    const hinted = practiceResponse(records, 'commute', first.id, 'hint', '', at);
    const restored = parseState(JSON.stringify({ ...freshState(), journeys: hinted })).journeys!;
    expect(restored.commute.stages[first.id].outputPractice?.hint).toBe(true);
    const assisted = practiceResponse(
      restored,
      'commute',
      first.id,
      'reviewed',
      'I need a few more minutes.',
      at,
    );
    const result = assisted.commute.stages[first.id];
    expect(result.outputPractice).toMatchObject({ result: 'supported', hint: false });
    expect(result.outputDue).toBe(at + 600000);
    expect(result.outputText).toBe(stage.outputText);
    expect(result.completed).toBe(true);
    const self = practiceResponse(
      assisted,
      'commute',
      first.id,
      'self',
      'Just a few minutes more, please.',
      result.outputDue,
    );
    expect(self.commute.stages[first.id].outputDue).toBe(result.outputDue! + 86400000);
    const done = practiceResponse(
      self,
      'commute',
      first.id,
      'reviewed',
      'I need a few more minutes.',
      result.outputDue! + 86400000,
    );
    expect(dueResponses(done, at + 90000000)).toHaveLength(0);
    expect(done.commute.stages[first.id].outputMode).toBe('supported');
    expect(done.commute.stages[first.id].outputPractice?.result).toBe('reviewed');
  });
  it('replays with a clean draft while keeping the original prerequisites and evidence', () => {
    const original = complete();
    const replay = restartStage(original);
    expect(stageAttempt(replay).outputText).toBeUndefined();
    expect(stageAttempt(replay).hinted).toBeUndefined();
    expect(stageAttempt(replay).outputHinted).toBeUndefined();
    const stages = {
      [first.id]: patchStage(replay, { phase: 5, outputText: 'Draft', outputHinted: true }),
      [second.id]: complete(second),
      [third.id]: freshStage(),
    };
    expect(isStageUnlocked(journey, stages, 2)).toBe(true);
    const saved = restore(stages, 2);
    expect(saved.stage).toBe(2);
    expect(saved.stages[first.id]).toMatchObject(original);
    expect(stageAttempt(saved.stages[first.id])).toMatchObject({
      phase: 5,
      outputText: 'Draft',
      outputHinted: true,
    });
    expect(isStageUnlocked(journey, saved.stages, 3)).toBe(false);
  });
  it('repairs a legacy replay jump at the gap, never grants missing prerequisites', () => {
    const stages = {
      [first.id]: freshStage(),
      [second.id]: complete(second),
      [third.id]: freshStage(),
    };
    expect(isStageUnlocked(journey, stages, 2)).toBe(false);
    const recovered = restore(stages, 2);
    expect(recovered.stage).toBe(0);
    expect(recovered.stages[first.id].completed).toBe(false);
    expect(recovered.stages[second.id].completed).toBe(true);
    expect(() => restore({ [second.id]: complete(second) }, 2)).toThrow('先修');
    expect(() => restore({ [first.id]: { ...freshStage(), replay: complete() } })).toThrow('重练');
  });
  it('supports old all-term completion and keeps only known transfer fields', () => {
    const legacy = {
      ...complete(),
      learningVersion: undefined,
      hinted: undefined,
      recognized: [...first.words, ...first.expressions].map(([term]) => term),
    };
    const transfer = { text: 'Wait for me.', hint: 2, checked: false, unknown: 'ignore' };
    const replay = patchStage(restartStage(legacy), {
      ...complete(),
      transfer,
      transferActive: true,
    });
    const saved = restore({ [first.id]: replay });
    const attempt = stageAttempt(saved.stages[first.id]);
    expect(attempt.transfer).toEqual({ text: 'Wait for me.', hint: 2, checked: false });
    expect(journeyPlan({ [journey.id]: saved }, 'work', 10)).toMatchObject({
      stage: 0,
      resuming: true,
    });
    const closed = restore({
      [first.id]: patchStage(saved.stages[first.id], { transferActive: false }),
    });
    expect(journeyPlan({ [journey.id]: closed }, 'work', 10)).toMatchObject({
      stage: 1,
      resuming: false,
    });
    for (const invalid of [{ hint: 4 }, { hint: -1 }, { hint: 0.5 }, { text: 'x'.repeat(501) }])
      expect(() =>
        restore({ [first.id]: { ...complete(), transfer: { ...transfer, ...invalid } } }),
      ).toThrow();
  });
  it('schedules a self-check on the output itself, then clears it after a reviewed replay', () => {
    const original = patchStage(undefined, { ...complete(), outputMode: 'self-checked' }, now);
    expect(original.outputDue).toBe(now + 600000);
    const replay = restartStage(original);
    expect(replay.outputDue).toBe(now + 600000);
    const done = patchStage(replay, { ...complete(), outputHinted: false }, now + 600000);
    expect(done.outputMode).toBe('self-checked');
    expect(stageAttempt(done).outputMode).toBe('reviewed');
    expect(done.outputDue).toBeUndefined();
  });
});

describe('spaced review across entry points', () => {
  it('keeps early course recall and course replays out of the interval ladder', () => {
    const s = finishLesson(freshState(), 'hello', 3, 0, now);
    let early = s;
    for (let t = 1; t <= 3; t++) early = reviewSkill(early, 'hello', true, now + t);
    expect(early.skills.hello).toEqual(s.skills.hello);
    let retry = reviewSkill(early, 'hello', false, now + 4);
    retry = finishLesson(retry, 'hello', 3, 0, now + 5);
    retry = finishScene(retry, 'greeting', 1, now + 6);
    retry = reviewSkill(retry, 'hello', true, now + 7);
    expect(retry.skills.hello).toMatchObject({ interval: 0, due: now + 600004, correctReviews: 0 });
    expect(reviewSkill(retry, 'hello', true, now + 600004).skills.hello.interval).toBe(1);
  });
  it('preserves due dates across application, understanding, error and early recall', () => {
    let s = recordKnowledge(freshKnowledge(), 'allocate', 'practice', 'Example', now);
    for (const action of ['recognize', 'understand', 'recognize', 'practice'] as const)
      s = recordKnowledge(s, 'allocate', action, '', now + 1);
    expect(s.records.allocate).toMatchObject({
      interval: 1,
      due: now + 86400000,
      introducedAt: now,
    });
    s = recordKnowledge(s, 'allocate', 'miss', '', now + 2);
    for (const action of ['practice', 'understand', 'again', 'recognize', 'assisted'] as const)
      s = recordKnowledge(s, 'allocate', action, '', now + 3);
    expect(s.records.allocate).toMatchObject({
      interval: 0,
      due: now + 600002,
      lapses: 1,
      assisted: 1,
    });
    expect(dueWordIds(s, now + 600001)).toEqual([]);
    expect(dueWordIds(s, now + 600002)).toEqual(['allocate']);
  });
  it('keeps hint use through reload without attributing a lapse or independent recall', () => {
    const s = parseKnowledge(recordKnowledge(freshKnowledge(), 'allocate', 'hint', '', now));
    const checked = recordKnowledge(s, 'allocate', 'recognize', '', now + 1);
    const result = parseKnowledge(checked).records.allocate;
    expect(result.assisted).toBe(1);
    expect(result.pendingHint).toBeUndefined();
    expect(result.recognitions).toBeUndefined();
    expect(result.lapses).toBeUndefined();
    expect(result.due).toBe(now + 600001);
  });
});

describe('local storage protection', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('does not replace a damaged original after temporary onboarding or practice', () => {
    const setItem = vi.fn();
    vi.stubGlobal('localStorage', { getItem: () => '{broken', setItem });
    const snapshot = loadProgress();
    expect(snapshot.raw).toBe('{broken');
    expect(saveProgress(finishLesson(snapshot.state, 'hello', 3, 0, now), snapshot)).toBe(
      'protected',
    );
    expect(setItem).not.toHaveBeenCalled();
  });
  it('detects another tab writing between saves and protects its newer record', () => {
    let raw: string | null = null;
    vi.stubGlobal('localStorage', {
      getItem: () => raw,
      setItem: (_: string, value: string) => {
        raw = value;
      },
    });
    const snapshot = loadProgress();
    expect(saveProgress(freshState(), snapshot)).toBe('saved');
    const updated = JSON.stringify(finishLesson(freshState(), 'hello', 3, 0, now));
    raw = updated;
    expect(saveProgress(freshState(), snapshot)).toBe('changed');
    expect(saveProgress(freshState(), snapshot)).toBe('protected');
    expect(raw).toBe(updated);
  });
});
