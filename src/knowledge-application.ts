import { knowledgeEntries, coreKnowledgeEntries, type KnowledgeEntry } from './knowledge';
import { generateScene } from './scene-generator';
import { communicationScenes } from './advanced-content';
import type { CommunicationScene, SceneQuestion } from './scene-schema';
import { lifeJourneys } from './life-content';
import { officeLab } from './office-lab';
import checks from './knowledge-checks.json' with { type: 'json' };

// The first alternative is the key in the data. The player orders each set
// using its own prompt, so reloading an exercise keeps its choices stable.
function question([prompt, answer, b, c, explanation]: string[]): SceneQuestion {
  return { prompt, options: [answer, b, c], answer, explanation };
}

function applicationChecks(e: KnowledgeEntry) {
  const row:
    | { understand: string[]; apply: string[]; replies: string[]; gap?: string[] }
    | undefined = Object.hasOwn(checks, e.id) ? checks[e.id as keyof typeof checks] : undefined;
  if (!row) return;
  return {
    analysisQuestion: question(row.understand),
    c1Question: question(row.apply),
    responseAlternatives: row.replies,
    exampleGap: row.gap,
  };
}

export function knowledgeToScene(id: string, advanced = false): CommunicationScene {
  const e = knowledgeEntries.find((e) => e.id === id);
  if (!e) throw new Error('知识单元未找到');
  const academic = e.domain === 'academic';
  const daily = e.domain === 'daily';
  const housing = e.scene === 'housing';
  const base = generateScene({
    request: `练习 ${e.term}：${e.zh}`,
    template: [...lifeJourneys, officeLab].some((j) => j.id === e.scene) ? 'meeting' : e.scene,
    level: advanced ? 'C1' : 'B2',
    product: '',
    facts: '',
  });
  const specific = applicationChecks(e);
  const role = academic ? '研究项目导师' : base.roles[0].job;
  const name = academic ? 'Alex' : base.roles[0].name;
  const context = academic
    ? '你在讨论模拟研究。现有样本有限，未证实因果关系；需区分假设、证据与结论。'
    : `${base.context} 本轮围绕 ${e.term} 展开。${daily ? '个人经历与安排按实际情况表达。' : '资源、效果和后续安排尚待核验；不能宣布预算已批准或效果已实现。'}`;
  const samples = [
    e.example,
    `Here, "${e.term}" means "${e.en}". We should clarify how that meaning applies to the situation.`,
    academic
      ? 'Before drawing a conclusion, I would check the evidence and consider limitations because the sample may not represent everyone.'
      : housing
        ? 'I would check the lease and confirm the inspection details before agreeing to any additional charge.'
        : daily
          ? 'Before suggesting a plan, I would ask what you enjoy and when you are available, rather than assume we share the same interests.'
          : 'Before making a commitment, I would verify the requirements and available resources because the proposal still needs approval.',
    housing
      ? 'Could you send the inspection details in writing? I will review them and follow up tomorrow if anything remains unclear.'
      : daily
        ? 'We could check with each other later this week and decide on a plan once we know our availability.'
        : 'We could review the evidence together next week, provided that we agree on the criteria and record any remaining questions.',
  ];
  const lines = [
    daily
      ? 'What would you like to share or ask in this situation?'
      : 'What would you propose or conclude in this situation?',
    `What do you mean by “${e.term}” in this context?`,
    'What would you need to verify before taking action?',
    'How should we follow up, and what should we review?',
  ];
  const task: CommunicationScene = {
    ...base,
    title: `${e.term} · 知识应用训练`,
    brief: `从含义与搭配进入沟通：${e.zh}。${e.usage}`,
    goal: `理解并运用 ${e.term}，解释含义、限制和下一步。`,
    context,
    knowledgeIds: [id],
    vocabulary: [{ en: e.term, zh: e.zh }, ...e.collocations.map((en) => ({ en, zh: e.usage }))],
    grammar: [e.usage, e.contrast, '用理由支持观点，保持事实与不确定性'],
    culture: [e.contrast, '先核对对方理解，不用复杂措辞掩盖信息不足。'],
    roles: [{ name, job: role, relationship: '共同讨论，提出追问并核对含义' }],
    listening: {
      line: e.example,
      question: e.question.prompt,
      options: e.question.options,
      answer: e.question.answer,
      explanation: e.question.why,
    },
    ...specific,
    nuance: e.contrast,
    expressions: [
      {
        basic: e.example,
        natural: e.example,
        fluent: `One point to consider is the meaning of ${e.term} in this context.`,
        explanation: '原句本身可以自然；不为了升级加入事实。第三句用于引入分析，不是同义替换。',
        usage: e.usage,
      },
      {
        basic: `What does ${e.term} mean here?`,
        natural: `Could you clarify how you are using ${e.term} in this situation?`,
        fluent:
          'I may be reading too much into that; could we clarify the meaning before drawing a conclusion?',
        explanation: '直接询问、礼貌澄清及限定自己的解读，适用目的不同。',
        usage: '对方的概念或词语可能有不同含义时。',
      },
      {
        basic: daily ? 'We should confirm the details.' : 'We should check the evidence.',
        natural: daily
          ? 'Could we check the details before agreeing on a plan?'
          : 'Could we review the evidence before making a commitment?',
        fluent: daily
          ? 'Let us clarify what has been agreed and what still needs to be confirmed before making arrangements.'
          : 'The conclusion remains tentative until we have checked the relevant evidence and limitations.',
        explanation: '从行动建议转为不确定性说明，不暗示已经验证结果。',
        usage: daily ? '个人安排或服务条款仍需确认时。' : '学术或项目判断尚不确定时。',
      },
    ],
    turns: base.turns.map((t, i) => ({
      ...t,
      role: `${name} · ${role}`,
      line: lines[i],
      zh: [
        daily ? '在这个情境中，你想分享或询问什么？' : '你的建议或解读是什么？',
        `这里的 ${e.term} 指什么？`,
        '行动前需核验什么？',
        '如何跟进，复审哪些内容？',
      ][i],
      sample: samples[i],
      rubric: {
        minWords: 1,
        criteria: [
          {
            label: [
              '表达具体建议或解读',
              '解释目标知识的场景含义',
              '说明需要核验的事实',
              '明确下一步及复审时间',
            ][i],
            pattern: '.+',
          },
          { label: '保留事实和不确定性边界', pattern: '.+' },
        ],
      },
      advanced: {
        label: '说明条件、理由或限定范围',
        pattern: '.+',
        hint: 'C1：用具体依据支持观点，并限定推断范围；不靠更复杂的词掩盖未知。',
      },
      task: [
        `结合场景表达观点，尝试 ${e.collocations[0]}，重点是意思准确。`,
        `用自己的话解释 ${e.term}；${e.contrast}`,
        '说明核验方法，不编造事实。',
        '约定复审内容和时间。',
      ][i],
      followUp: [
        'Please clarify the meaning behind that expression.',
        'What evidence or conditions would affect your view?',
        'What should our next step be?',
        'Thanks. Please summarize the agreed action and the remaining uncertainty.',
      ][i],
    })),
    environment: {
      ...base.environment,
      heading: academic ? 'ACADEMIC · EVIDENCE & REASONING' : 'KNOWLEDGE · COMMUNICATION',
      stages: [
        'Apply the idea',
        'Explain the meaning',
        daily ? 'Clarify the details' : 'Check the evidence',
        'Agree next steps',
      ],
      objects: ['Meaning', daily ? 'Details' : 'Evidence', 'Action'],
    },
  };

  // The extended entries come from actual communication scenes. Use their
  // existing four turns and audio instead of synthesizing unrelated questions
  // about funding or treating a full sentence as a dictionary headword.
  const parent = communicationScenes.find((s) => s.id === e.scene);
  if (!parent || !specific || coreKnowledgeEntries.includes(e)) return task;
  return {
    ...parent,
    source: task.source,
    customization: task.customization,
    title: task.title,
    knowledgeIds: [id],
    brief: `先听懂「${e.zh}」在这里的用法，再试着和${parent.roles[0].name}完成这段对话。`,
    goal: `${parent.goal} 留意「${e.zh}」在对话里的作用。`,
    vocabulary: task.vocabulary,
    listening: task.listening,
    ...specific,
    previousTurns: task.turns,
  };
}
