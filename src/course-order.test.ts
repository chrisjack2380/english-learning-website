import { describe, expect, it } from 'vitest';
import { communicationScenes } from './advanced-content';
import { lessons, matches, sceneForLesson, scenes } from './content';
import { basicJourney, communicationJourney } from './journey-adapters';
import type { LearningJourney } from './journey-schema';
import { coreKnowledgeEntries } from './knowledge';
import { knowledgeToScene } from './knowledge-application';
import { dialogueOptions, exerciseOptions, optionOrder, questionKey } from './option-order';

function expectSpread(positions: number[]) {
  expect(new Set(positions)).toEqual(new Set([0, 1, 2]));
  for (const index of [0, 1, 2]) {
    expect(positions.filter((i) => i === index).length).toBeLessThanOrEqual(
      Math.ceil(positions.length * 0.6),
    );
  }
}

const beginners = lessons.filter((lesson) => !lesson.track);
function checkGuided(journeys: LearningJourney[]) {
  const listening: number[] = [];
  const replies: number[] = [];
  for (const journey of journeys) {
    const [stage] = journey.stages;
    const key = questionKey(journey.id, stage.id);
    expect(stage.id).toBe('guided');
    expect(key).toContain(journey.id);
    const listen = optionOrder(stage.listening.options, key, 'listen');
    const reply = optionOrder(stage.output.options, key, 'reply');
    listening.push(listen.indexOf(stage.listening.answer));
    replies.push(reply.indexOf(stage.output.answer));
  }
  expectSpread(listening);
  expectSpread(replies);
}

describe('stable option order beyond life journeys', () => {
  it('distinguishes guided courses, exploration and knowledge while retaining life-stage keys', () => {
    expect(questionKey('commute', 'leave-home')).toBe('leave-home');
    checkGuided(beginners.map((l) => basicJourney(sceneForLesson(l.id), 'course-' + l.id)));
    checkGuided(communicationScenes.map((s) => communicationJourney(s, 'scene-' + s.id)));
    for (const suffix of ['', '-c1']) {
      checkGuided(
        communicationScenes.map((s) => communicationJourney(s, 'course-' + s.id + suffix)),
      );
    }
    checkGuided(
      coreKnowledgeEntries.map((e) =>
        communicationJourney(knowledgeToScene(e.id), 'knowledge-' + e.id),
      ),
    );
  });

  it('spreads both checks in every four-turn track and preserves the correct feedback', () => {
    for (const track of [undefined, 'intermediate', 'advanced']) {
      for (const round of [0, 1]) {
        const positions = lessons
          .filter((l) => l.track === track)
          .map((l) => {
            const q = l.questions[round];
            const original = [...q.options!];
            const ordered = exerciseOptions(q);
            expect(ordered).toEqual(exerciseOptions(q));
            expect(q.options).toEqual(original);
            expect(ordered.filter((o) => matches(o, q))).toEqual([q.answer]);
            return ordered.indexOf(q.answer!);
          });
        expectSpread(positions);
      }
    }
  });

  it('letters follow presentation order while answers and feedback stay on their own turns', () => {
    for (const routes of [
      beginners.map((l) => ({ key: l.id, scene: sceneForLesson(l.id) })),
      scenes
        .filter((s) => ['greeting', 'cafe', 'directions'].includes(s.id))
        .map((scene) => ({ key: scene.id, scene })),
    ]) {
      const positions = routes.flatMap(({ key, scene }) =>
        scene.turns.map((turn, index) => {
          const original = structuredClone(turn);
          const options = dialogueOptions(turn.options, key, index);
          expect(options).toEqual(dialogueOptions(turn.options, key, index));
          expect(turn).toEqual(original);
          expect(options.filter((o) => matches(o, { answer: turn.correct }))).toEqual([
            turn.correct,
          ]);
          return options.indexOf(turn.correct);
        }),
      );
      expectSpread(positions);
    }
  });
});
