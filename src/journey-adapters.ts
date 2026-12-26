import type { CommunicationScene } from './scene-schema';
import type { Scene } from './content';
import type { LearningJourney, JourneyStage } from './journey-schema';
import { lifeJourneys } from './life-content';
import { knowledgeEntries, lookupKnowledge } from './knowledge';
import { adultOutput, adultTranslations } from './legacy-teaching';
import { beginnerVocabulary } from './beginner-teaching';
import { replyTranslations } from './translations';
import basicExpressions from './basic-expressions.json' with { type: 'json' };

// Same topic, one meaningful difference. Matching the whole first line avoids
// coupling listening alternatives to a route ID or to unrelated later turns.
const beginnerListening = new Map([
  ['Hello!', ['回头见！', '欢迎回来！']],
  ['One cup or two cups?', ['一个杯子还是三个杯子？', '两个杯子还是三个杯子？']],
  ['Hi! What would you like?', ['你好！你想要多大的？', '你好！你还想再要一杯吗？']],
  ['Where is the cup?', ['哪个是你的杯子？', '杯子里有什么？']],
  ['Hello. Can I help you?', ['你好，能帮帮我吗？', '你好，你需要我带路吗？']],
]);

function guidedResponse(scene: CommunicationScene, challenge: boolean): JourneyStage['output'] {
  const simple = adultOutput(scene.id);
  const [first, , later, final] = scene.turns;
  if (scene.knowledgeIds?.length) {
    const entry = knowledgeEntries.find((e) => e.id === scene.knowledgeIds![0]);
    if (entry) {
      return {
        ...simple,
        prompt: 'What would you like to say in this situation?',
        zh: entry.translation,
        intent: `用学过的表达传达这句话的意思，留意「${entry.zh}」的用法。`,
        answer: entry.example,
        options: [entry.example, ...(scene.responseAlternatives ?? [later.sample, final.sample])],
        equivalents: [],
        why: scene.responseAlternatives ? scene.analysisQuestion.explanation : entry.contrast,
      };
    }
  }
  if (!challenge && !scene.customization && scene.source !== 'ai') return simple;
  // All three utterances come from the same conversation. The later turns address
  // different tasks. Do not substitute a natural expression for the answer to a different task.
  const goal = first.task.replace(/至少\s*\d+\s*(?:个英文单词|词)。?$/, '');
  return {
    prompt: first.line,
    zh: challenge ? `${goal}本轮重点是${first.advanced.label}。` : goal,
    intent: challenge ? first.advanced.label : first.rubric.criteria[0].label,
    answer: first.sample,
    options: [first.sample, later.sample, final.sample],
    equivalents: [],
    why: challenge ? first.advanced.hint : first.rubric.criteria.map((c) => c.label).join('、'),
    reply: first.followUp,
    replyZh: replyTranslations[first.followUp] || '',
  };
}

export function communicationJourney(
  scene: CommunicationScene,
  id: string,
  challenge = id.endsWith('-c1') || scene.customization?.level === 'C1',
): LearningJourney {
  const base = lifeJourneys.find(
    (j) =>
      j.id ===
      (scene.category === 'daily'
        ? 'hotel'
        : scene.category === 'social'
          ? 'commute'
          : 'office-day'),
  )!;
  const stage = base.stages[scene.category === 'social' ? 4 : scene.category === 'daily' ? 0 : 2];
  // Start from reviewed vocabulary, replacing entries only when a full dictionary unit exists.
  const mapped = (scene.knowledgeIds || [])
    .map((id) => knowledgeEntries.find((e) => e.id === id)?.term || '')
    .concat(scene.vocabulary.map((v) => v.en))
    .map(lookupKnowledge)
    .filter((e) => !!e)
    .map(
      (e) =>
        [
          e.term,
          e.zh,
          e.en,
          e.example,
          e.translation,
          e.collocations.join(';'),
        ] as JourneyStage['words'][number],
    );
  // Keep the first version of each word. A background example with the
  // same spelling must not replace the lesson's actual quote and translation.
  const candidates = [...mapped, ...stage.words];
  const words = candidates
    .filter(([term], i) => candidates.findIndex(([word]) => word === term) === i)
    .slice(0, 6);
  return {
    id,
    title: scene.title,
    english: scene.english,
    level: challenge ? 'C1' : scene.levels.filter((level) => level !== 'C1').join(' / ') || 'B2',
    goal: scene.goal,
    stages: [
      {
        ...stage,
        id: 'guided',
        title: challenge ? '先理解，再辨析回应' : '先理解，再应用',
        place: scene.location,
        image: scene.category === 'daily' ? 5 : scene.category === 'social' ? 3 : 7,
        role: scene.roles[0].name,
        intro: scene.listening.line,
        introZh: `听力重点：${scene.listening.explanation}`,
        words,
        expressions: scene.knowledgeIds?.length
          ? [
              [scene.listening.line, words[0][4], scene.listening.explanation],
              ...scene.expressions
                .filter((e) => e.natural !== scene.listening.line)
                .slice(0, 1)
                .map((e): JourneyStage['expressions'][number] => [
                  e.natural,
                  adultTranslations[e.natural] || e.usage,
                  e.explanation,
                ]),
            ]
          : scene.expressions
              .slice(0, 2)
              .map((e) => [e.natural, adultTranslations[e.natural] || e.usage, e.explanation]),
        listening: {
          line: scene.listening.line,
          zh: `听力重点：${scene.listening.explanation}`,
          question: scene.listening.question,
          options: scene.listening.options,
          answer: scene.listening.answer,
          why: scene.listening.explanation,
        },
        cloze: (() => {
          if (scene.exampleGap) {
            const [answer, ...choices] = scene.exampleGap;
            const { line } = scene.listening;
            const at = line.indexOf(answer);
            if (at < 0) throw Error('填空与原句不匹配');
            return {
              before: line.slice(0, at),
              after: line.slice(at + answer.length),
              answer,
              choices,
              alternatives: [],
              zh: words[0][4],
              why: scene.analysisQuestion.explanation,
            };
          }
          const w = words.find((w) => w[3].toLowerCase().includes(w[0].toLowerCase()))!;
          const at = w[3].toLowerCase().indexOf(w[0].toLowerCase());
          return {
            before: w[3].slice(0, at),
            answer: w[3].slice(at, at + w[0].length),
            after: w[3].slice(at + w[0].length),
            alternatives: [],
            zh: w[4],
            why: w[2],
          };
        })(),
        output: guidedResponse(scene, challenge),
        task: scene.goal,
      },
    ],
  };
}
export function basicJourney(scene: Scene, id: string, focusTerm?: string): LearningJourney {
  const base = lifeJourneys.find(
    (j) =>
      j.id ===
      (scene.id === 'cafe' ? 'dining' : scene.id === 'directions' ? 'commute' : 'office-day'),
  )!;
  const stage = base.stages[scene.id === 'cafe' ? 1 : scene.id === 'directions' ? 1 : 0];
  const words = beginnerVocabulary[scene.id] || beginnerVocabulary.greeting;
  const line = words[0][3],
    at = line.toLowerCase().indexOf(words[0][0]);
  const first = scene.turns[0];
  const focus = basicExpressions.find((e) => e.en === focusTerm);
  const expressions = focus
    ? [focus, ...scene.expressions.filter((e) => e.en !== focus.en)]
    : scene.expressions;
  return {
    id,
    title: scene.title,
    english: scene.english,
    level: scene.level,
    goal: scene.description,
    stages: [
      {
        ...stage,
        id: 'guided',
        title: '先理解，再练习',
        role: first.speaker,
        intro: first.line,
        introZh: first.zh,
        words,
        expressions: expressions
          .slice(0, 2)
          .map((e) => [e.en, e.zh, '先听懂意思，再跟读；简单表达可以完成真实沟通。']),
        listening: {
          line: first.line,
          zh: first.zh,
          question: '这句话的意思是什么？',
          options: [
            first.zh,
            ...(beginnerListening.get(first.line) ?? scene.turns.slice(1, 3).map((t) => t.zh)),
          ],
          answer: first.zh,
          why: first.feedback,
        },
        cloze: {
          before: line.slice(0, at),
          answer: line.slice(at, at + words[0][0].length),
          after: line.slice(at + words[0][0].length),
          alternatives: [],
          zh: words[0][4],
          why: words[0][2],
        },
        output: {
          prompt: first.line,
          zh: first.task,
          options: first.options,
          answer: first.correct,
          equivalents: [...(first.equivalents || []), first.sample],
          why: first.feedback,
          reply: 'Thank you. Let us continue.',
          replyZh: '谢谢。我们继续。',
        },
      },
    ],
  };
}
