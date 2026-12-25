import { describe, expect, it } from 'vitest';
import { knowledgeEntries, knowledgeRoute, lookupKnowledge, reviewAlternatives } from './knowledge';
import { basicJourney, communicationJourney } from './journey-adapters';
import { knowledgeToScene } from './knowledge-learning';
import { scenes } from './content';
import { lifeJourneys } from './life-content';
import { officeLab } from './office-lab';
import { contextRecall, stageRecallTerms } from './context-practice';
import { contrastsFor, orderedChoices } from './recall';

describe('knowledge checks and entry points', () => {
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
