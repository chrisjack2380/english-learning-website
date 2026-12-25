import { describe, expect, it } from 'vitest';
import { knowledgeEntries, knowledgeRoute, lookupKnowledge, reviewAlternatives } from './knowledge';
import { basicJourney, communicationJourney } from './journey-adapters';
import { knowledgeToScene } from './knowledge-application';
import { scenes, matches } from './content';
import { exerciseOptions } from './option-order';
import { equivalentOutput } from './journey-learning';
import clips from './audio-manifest.json';
import { lifeJourneys } from './life-content';
import { officeLab } from './office-lab';
import { contextRecall, stageRecallTerms } from './context-practice';
import { contrastsFor, orderedChoices } from './recall';

describe('knowledge checks and entry points', () => {
  it('uses specific inferences and keeps all three positions plausible at each level', () => {
    const entries = knowledgeEntries.filter((e) => knowledgeRoute(e).kind === 'communication');
    expect(entries.length).toBeGreaterThanOrEqual(78);
    for (const field of ['analysisQuestion', 'c1Question'] as const) {
      const questions = entries.map((e) => knowledgeToScene(e.id)[field]);
      expect(new Set(questions.map((q) => q.prompt)).size).toBe(entries.length);
      expect(new Set(questions.flatMap((q) => q.options.filter((o) => o !== q.answer))).size).toBe(
        entries.length * 2,
      );
      const positions = [0, 0, 0];
      let longest = 0;
      for (const q of questions) {
        expect(q.explanation.length).toBeGreaterThan(10);
        expect(q.prompt).not.toContain(q.answer);
        expect(new Set(q.options).size).toBe(3);
        expect(q.options.filter((o) => matches(o, q))).toEqual([q.answer]);
        positions[exerciseOptions(q).indexOf(q.answer)]++;
        if (q.options.every((o) => o === q.answer || o.length < q.answer.length)) longest++;
      }
      expect(Math.min(...positions)).toBeGreaterThanOrEqual(entries.length * 0.22);
      expect(Math.max(...positions)).toBeLessThanOrEqual(entries.length * 0.45);
      expect(longest).toBeLessThan(entries.length * 0.4);
    }
  });
  it('uses the example in guided responses, checks the distractors and has audio for every application dialogue', () => {
    const recordings = clips as Record<string, string>;
    const pairs = new Set<string>();
    const entries = knowledgeEntries.filter((e) => knowledgeRoute(e).kind === 'communication');
    for (const e of entries) {
      const scene = knowledgeToScene(e.id);
      expect(scene.analysisQuestion.prompt).not.toBe(scene.c1Question.prompt);
      const stage = communicationJourney(scene, 'knowledge-' + e.id).stages[0];
      expect(stage.output.answer).toBe(e.example);
      const { before, answer, after, choices } = stage.cloze;
      expect(before + answer + after, e.id).toBe(e.example);
      expect(answer, e.id).not.toBe(e.example);
      if (choices) {
        expect(new Set([answer, ...choices]).size, e.id).toBe(3);
        expect(choices.some((x) => equivalentOutput(x, answer, []))).toBe(false);
      }
      expect(stage.expressions[0].slice(0, 2)).toEqual([e.example, e.translation]);
      const replies = stage.output.options;
      expect(new Set(replies).size).toBe(3);
      expect(replies.filter((t) => equivalentOutput(t, e.example, []))).toEqual([e.example]);
      pairs.add(
        replies
          .filter((s) => s !== e.example)
          .sort()
          .join('|'),
      );
      for (const text of [
        stage.output.prompt,
        stage.output.answer,
        stage.output.reply,
        scene.listening.line,
        ...stage.expressions.map((x) => x[0]),
        ...scene.turns.flatMap((t) => [t.line, t.sample, t.followUp]),
        ...scene.expressions.flatMap((x) => [x.basic, x.natural, x.fluent]),
      ]) {
        expect(recordings[text], e.id + ' ' + text).toBeTruthy();
      }
    }
    expect(pairs.size).toBe(entries.length);
  });
  it('spreads the correct meanings and recall words over all three slots without stock distractors', () => {
    const distribution = [0, 0, 0],
      review = [0, 0, 0];
    const repeatedPairs = new Map<string, number>();
    for (const e of knowledgeEntries) {
      const { options, answer } = e.question;
      expect(new Set(options).size, e.id).toBe(3);
      expect(options).toContain(answer);
      expect(answer).toBe(e.zh);
      distribution[options.indexOf(answer)]++;
      const others = reviewAlternatives(e);
      expect(others, e.id).toHaveLength(2);
      expect(others).not.toContain(e.term);
      expect(
        contrastsFor(e.term)
          .map((p) => p.meaning)
          .sort(),
      ).toEqual(options.filter((v) => v !== answer).sort());
      const pair = others.slice().sort().join('|');
      repeatedPairs.set(pair, (repeatedPairs.get(pair) || 0) + 1);
      const q = contextRecall(e, others);
      expect(q.hint.toLowerCase(), e.id).not.toContain(e.term.toLowerCase());
      const shuffled = orderedChoices(e.term, contrastsFor(e.term), 0, 'word-review');
      review[shuffled.indexOf(q.answer)]++;
    }
    expect(Math.max(...repeatedPairs.values())).toBeLessThan(6);
    for (const counts of [distribution, review]) {
      expect(Math.min(...counts)).toBeGreaterThan(knowledgeEntries.length * 0.25);
      expect(Math.max(...counts)).toBeLessThan(knowledgeEntries.length * 0.42);
    }
  });
  it('distinguishes all life-stage tasks with answer-free situation cues, including ambiguous morning routines', () => {
    const situations = new Set<string>();
    for (const journey of lifeJourneys)
      for (const stage of journey.stages) {
        for (const term of stageRecallTerms(stage)) {
          const entry = lookupKnowledge(term)!;
          const q = contextRecall(
            entry,
            stage.words.map((w) => w[0]),
          );
          expect(q.clue).toBeTruthy();
          expect(q.hint).toBeTruthy();
          expect(q.clue + q.hint).not.toMatch(/[a-z]/i);
          expect(q.hint).not.toBe(entry.zh);
          expect(q.clue).not.toBe(entry.translation);
          expect(q.line, term).toContain('________');
          expect(q.line.toLowerCase()).not.toContain(term.toLowerCase());
          expect(q.options).toContain(term);
          situations.add(q.clue);
        }
      }
    expect(situations.size).toBe(lifeJourneys.flatMap((j) => j.stages).length * 3);
    const morning = contextRecall(lookupKnowledge('wake up')!, [
      'wake up',
      'get ready',
      'leave home',
    ]);
    expect(morning.clue).toContain('睁开');
    expect(morning.line).toContain('________');
    expect(morning.options).toContain('get ready');
  });
  it('every entry can open a stage containing its term or an explicit communication task', () => {
    const office: string[] = [];
    for (const e of knowledgeEntries) {
      const route = knowledgeRoute(e);
      if (route.kind === 'communication') {
        const scene = knowledgeToScene(route.knowledgeId);
        expect(scene.knowledgeIds).toEqual([e.id]);
        expect(scene.listening.line).toBe(e.example);
        expect(
          communicationJourney(scene, 'test').stages[0].words.some((w) => w[0] === e.term),
          e.id,
        ).toBe(true);
        continue;
      }
      const stage =
        route.kind === 'journey'
          ? route.journey.stages.find((s) => s.id === route.stageId)!
          : basicJourney(scenes.find((s) => s.id === route.sceneId)!, 'test', route.focusTerm)
              .stages[0];
      expect(
        [...stage.words, ...stage.expressions].some((w) => w[0] === e.term),
        e.term,
      ).toBe(true);
      if (route.kind === 'journey' && route.journey.id === officeLab.id) office.push(e.term);
    }
    expect(office).toHaveLength(8);
    expect(knowledgeEntries.length).toBeGreaterThanOrEqual(395);
  });
});
