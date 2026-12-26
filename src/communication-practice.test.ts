import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { communicationScenes } from './advanced-content';
import clips from './audio-manifest.json';
import basicExpressions from './basic-expressions.json';
import { scenes } from './content';
import {
  clearCommunicationDrafts,
  communicationDraftKey,
  readCommunicationDraft,
  saveCommunicationDraft,
} from './communication-draft';
import { basicJourney, communicationJourney } from './journey-adapters';
import { equivalentOutput, freshStage } from './journey-learning';
import { lookupKnowledge } from './knowledge';
import { knowledgeToScene } from './knowledge-application';
import { freshState, parseState } from './learning';
import { lifeJourneys } from './life-content';
import { generateScene } from './scene-generator';

describe('graded, contextual guided practice', () => {
  it('keeps the same input but gives C1 a distinct contextual task and recorded audio', () => {
    const manifest = clips as Record<string, string>;
    const pairs = new Set<string>();
    for (const scene of communicationScenes) {
      const intermediate = communicationJourney(scene, `course-${scene.id}`);
      const advanced = communicationJourney(scene, `course-${scene.id}-c1`);
      const task = advanced.stages[0].output;
      const starter = intermediate.stages[0].output;
      expect(advanced.level).toBe('C1');
      expect(intermediate.level).not.toContain('C1');
      expect(advanced.stages[0].words).toEqual(intermediate.stages[0].words);
      expect(task.intent).toBe(scene.turns[0].advanced.label);
      expect(task.answer).toBe(scene.turns[0].sample);
      expect(task.answer).not.toBe(starter.answer);
      expect(task.replyZh).toBeTruthy();
      for (const line of [task.prompt, task.answer, task.reply])
        expect(manifest[line], line).toBeTruthy();
      for (const q of [task, starter]) {
        expect(new Set(q.options).size).toBe(3);
        expect(q.options.filter((text) => equivalentOutput(text, q.answer, q.equivalents))).toEqual(
          [q.answer],
        );
        pairs.add(q.options.filter((text) => text !== q.answer).join('|'));
      }
    }
    expect(pairs.size).toBe(communicationScenes.length * 2);
  });

  it('targets the selected introductory expression and round-trips its own progress', () => {
    for (const { en } of basicExpressions) {
      const e = lookupKnowledge(en)!;
      const scene = scenes.find((s) => s.id === e.scene)!;
      const route = basicJourney(scene, `knowledge-${e.id}`, en);
      expect(route.stages[0].expressions[0][0]).toBe(en);
      expect(new Set(route.stages[0].expressions.map(([text]) => text)).size).toBe(2);
      const state = {
        ...freshState(),
        journeys: {
          [route.id]: { stage: 0, at: 1, stages: { guided: { ...freshStage(), phase: 1 } } },
        },
      };
      expect(parseState(JSON.stringify(state)).journeys?.[route.id].stages.guided.phase).toBe(1);
    }
  });

  it('uses the source example and contrasts the same action instead of later turns', () => {
    const scene = knowledgeToScene('allocate', false);
    const task = communicationJourney(scene, 'knowledge-allocate').stages[0].output;
    expect(task.answer).toBe(lookupKnowledge('allocate')?.example);
    expect(task.options).toEqual([task.answer, ...scene.responseAlternatives!]);
    expect(task.options[1]).toContain('fewer resources');
    expect(task.options[2]).toContain('the next project');
    for (const option of task.options.slice(1)) {
      expect(scene.turns.map((turn) => turn.sample)).not.toContain(option);
      expect(equivalentOutput(option, task.answer, task.equivalents)).toBe(false);
    }
  });

  it('uses contextual listening prompts and recognizes short variants without accepting reversed meanings', () => {
    const stages = lifeJourneys.flatMap((j) => j.stages);
    expect(new Set(stages.map((s) => s.listening.question)).size).toBe(stages.length);
    for (const { listening, output } of stages) {
      expect(new Set(listening.options).size).toBe(3);
      expect(listening.options).toContain(listening.answer);
      expect(output.intent).toBeTruthy();
      expect(new Set(output.options).size).toBe(3);
    }
    const { output, listening } = stages[0];
    expect(listening.answer).toContain('7:40');
    expect(
      equivalentOutput('Can you give me two more minutes?', output.answer, output.equivalents),
    ).toBe(true);
    expect(
      equivalentOutput('I need a couple more minutes.', output.answer, output.equivalents),
    ).toBe(true);
    expect(equivalentOutput('I can leave now.', output.answer, output.equivalents)).toBe(false);
  });
});

describe('tab-scoped conversation drafts', () => {
  const scene = communicationScenes[0];
  const key = communicationDraftKey(scene, 'meeting', false)!;
  const draft = {
    answers: [{ text: 'We need more time.', revised: true }],
    answer: 'How about a pilot?',
    revised: false,
    mistakes: 1,
    score: 2,
  };
  beforeEach(() => {
    const values = new Map<string, string>();
    vi.stubGlobal('sessionStorage', {
      getItem: (k: string) => values.get(k) ?? null,
      setItem: (k: string, v: string) => values.set(k, v),
      removeItem: (k: string) => values.delete(k),
      key: (n: number) => [...values.keys()][n],
      get length() {
        return values.size;
      },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('isolates levels, courses and exploration, omitting model settings, private scenarios and feedback', () => {
    const data = {
      ...draft,
      aiAuto: true,
      confirmed: true,
      feedback: 'advice',
      answers: [{ ...draft.answers[0], role: 'other', prompt: 'unrelated' }],
    };
    expect(saveCommunicationDraft(key, data)).toBe(true);
    expect(readCommunicationDraft(key, 4)).toEqual(draft);
    expect(
      readCommunicationDraft(communicationDraftKey(scene, 'meeting-c1', true), 4),
    ).toBeUndefined();
    expect(
      readCommunicationDraft(communicationDraftKey(scene, undefined, false), 4),
    ).toBeUndefined();
    const custom = generateScene({
      template: 'meeting',
      level: 'B2',
      request: 'meeting',
      product: '',
      facts: '',
    });
    expect(communicationDraftKey(custom, undefined, false)).toBeUndefined();
    expect(communicationDraftKey({ ...custom, source: 'ai' }, undefined, false)).toBeUndefined();
    sessionStorage.setItem('other', 'untouched');
    clearCommunicationDrafts();
    expect(sessionStorage.getItem('other')).toBe('untouched');
    expect(readCommunicationDraft(key, 4)).toBeUndefined();
  });
  it('refuses malformed, complete and oversized drafts and tolerates blocked storage', () => {
    for (const raw of [
      '{',
      JSON.stringify({ ...draft, score: 3 }),
      JSON.stringify({ ...draft, answer: 'x'.repeat(1501) }),
    ]) {
      sessionStorage.setItem(key, raw);
      expect(readCommunicationDraft(key, 4)).toBeUndefined();
    }
    saveCommunicationDraft(key, draft);
    expect(readCommunicationDraft(key, 1)).toBeUndefined();
    expect(saveCommunicationDraft(key)).toBe(true);
    expect(readCommunicationDraft(key, 4)).toBeUndefined();
    vi.stubGlobal('sessionStorage', undefined);
    expect(saveCommunicationDraft(key, draft)).toBe(false);
    expect(readCommunicationDraft(key, 4)).toBeUndefined();
    expect(() => clearCommunicationDrafts()).not.toThrow();
  });
});
