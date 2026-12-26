import { expect, it } from 'vitest';
import { lifeJourneys } from './life-content';
import { optionOrder } from './option-order';
import { knowledgeEntries, reviewAlternatives } from './knowledge';
import { contextRecall, stageRecallTerms } from './context-practice';
import { equivalentOutput } from './journey-learning';

it('does not give away the reply by the listening answer position', () => {
  const all = lifeJourneys.flatMap((j) => j.stages);
  const positions = all.map((s) => [
    optionOrder(s.listening.options, s.id, 'listen').indexOf(s.listening.answer),
    optionOrder(s.output.options, s.id, 'reply').indexOf(s.output.answer),
  ]);
  expect(positions.every((pair) => pair.every((v) => v >= 0))).toBe(true);
  expect(positions.filter(([a, b]) => a === b).length).toBeLessThan(20);
  expect(new Set(positions.slice(0, 5).flat()).size).toBe(3);
  const distribution = (a: number[]) => [0, 1, 2].map((i) => a.filter((x) => x === i).length);
  const counts = distribution(
    knowledgeEntries.map((e) => e.question.options.indexOf(e.question.answer)),
  );
  for (const n of counts) expect(n / knowledgeEntries.length).toBeGreaterThanOrEqual(0.25);
  expect(Math.max(...counts) / knowledgeEntries.length).toBeLessThanOrEqual(0.4);
  const common = new Set(['allocate', 'assess', 'follow up', 'subject to approval']);
  const distractors = knowledgeEntries.flatMap(reviewAlternatives);
  const qs = all.flatMap((s) =>
    stageRecallTerms(s).map((term) =>
      contextRecall(
        knowledgeEntries.find((e) => e.term === term)!,
        s.words.map((w) => w[0]),
      ),
    ),
  );
  const leaked = qs.filter((q) => q.hint.toLowerCase().includes(q.answer.toLowerCase())).length;
  expect(leaked).toBe(0);
  expect(distractors.filter((x) => common.has(x)).length).toBeLessThan(distractors.length * 0.05);
});
it('only the reviewed equivalents and not a conflicting answer pass directly', () => {
  const output = lifeJourneys[0].stages[0].output;
  for (const answer of [
    'Could you give me two more minutes?',
    'Can you give me two more minutes?',
    'I need a couple more minutes.',
  ])
    expect(equivalentOutput(answer, output.answer, output.equivalents)).toBe(true);
  expect(equivalentOutput('I do not need more time.', output.answer, output.equivalents)).toBe(
    false,
  );
});
