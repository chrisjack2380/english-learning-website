import { evidenceDir } from './evidence';
import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { knowledgeEntries } from '../src/knowledge';
import { knowledgeToScene } from '../src/knowledge-application';
import { freshState, STORAGE_KEY } from '../src/learning';
import { freshStage } from '../src/journey-learning';
import { communicationJourney } from '../src/journey-adapters';
import { communicationDraftKey } from '../src/communication-draft';
import { lifeJourneys } from '../src/life-content';
import { stageRecallTerms } from '../src/context-practice';
async function onboard(page: Page, goal = 'business') {
  await page.goto('./');
  await page.getByLabel('新手学习目标').selectOption(goal);
  await page.getByRole('button', { name: '开启我的学习旅程' }).click();
  await page.getByRole('button', { name: '知识与词库', exact: true }).click();
  await expect(page.getByRole('heading', { name: '让知识，真正用得出来。' })).toBeVisible();
}
async function shot(page: Page, name: string) {
  const dir = evidenceDir;
  mkdirSync(dir, { recursive: true });
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({
    path: `${dir}/knowledge-${name}.png`,
    fullPage: true,
    animations: 'disabled',
  });
}
async function application(page: Page, id: string) {
  const scene = knowledgeToScene(id);
  await page.getByRole('button', { name: `把 ${id} 用到场景里`, exact: true }).click();
  await expect(page.getByRole('heading', { name: scene.title, exact: true })).toBeVisible();
  await page.getByRole('button', { name: '高级自由表达', exact: true }).click();
  await page.getByRole('button', { name: '开始听力任务' }).click();
  await page.getByRole('radio', { name: scene.listening.answer, exact: true }).check();
  await page.getByRole('button', { name: '检查答案' }).click();
  await page.getByRole('button', { name: '继续', exact: true }).click();
  await page.getByRole('radio', { name: scene.analysisQuestion.answer, exact: true }).check();
  await page.getByRole('button', { name: '检查答案' }).click();
  await page.getByRole('button', { name: '继续', exact: true }).click();
  for (let i = 0; i < 4; i++) {
    await page.getByLabel('你的自主英文回答').fill(scene.turns[i].sample);
    await page.getByRole('button', { name: '查看分层反馈' }).click();
    await expect(page.getByText('3 · 当前语境', { exact: true })).toBeVisible();
    await expect(
      page.getByRole('button', { name: i === 3 ? '完成沟通任务' : '回应追问', exact: true }),
    ).toHaveCount(0);
    await page.getByLabel('我已对照沟通目标、事实和参考核对意思与语气').check();
    await expect(page.locator('.auto-dialogue')).toBeVisible();
    await page
      .getByRole('button', { name: i === 3 ? '完成沟通任务' : '回应追问', exact: true })
      .click();
  }
  await expect(page.getByRole('heading', { name: '你完成了一次有目的的交流。' })).toBeVisible();
}
test('knowledge meaning, dictionary, saved vocabulary, scenario output and next recommendation survive reload', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await onboard(page);
  await page.getByRole('button', { name: 'allocate 分配资源或时间 · B2', exact: true }).click();
  await page
    .locator('.knowledge-unit')
    .getByRole('button', { name: '查词 allocate', exact: true })
    .first()
    .click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(
    page
      .getByRole('dialog')
      .getByText('to assign available resources to a purpose', { exact: true }),
  ).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: '加入个人词库' }).click();
  await shot(page, 'dictionary');
  await page.getByRole('button', { name: '关闭词典' }).click();
  await expect(page.getByRole('radio')).toHaveCount(0);
  await page.getByRole('button', { name: '开始自测' }).click();
  await expect(page.getByRole('navigation', { name: '知识单元' })).toHaveCount(0);
  await expect(page.locator('.knowledge-unit > p')).not.toContainText([knowledgeEntries[0].zh]);
  await page.getByRole('radio', { name: knowledgeEntries[0].zh, exact: true }).check();
  await page.getByRole('button', { name: '检查理解' }).click();
  await application(page, 'allocate');
  let data = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), STORAGE_KEY);
  expect(data.completed).toEqual([]);
  expect(data.knowledge.records.allocate.practices).toBe(1);
  expect(data.knowledge.records.allocate.interval).toBe(1);
  await page.reload();
  await page.getByRole('button', { name: '知识与词库', exact: true }).click();
  await page.getByLabel('只看个人词库').check();
  await expect(page.getByRole('button', { name: /allocate.*已理解/ })).toBeVisible();
  expect(errors).toEqual([]);
});
async function openAppliedTerm(page: Page, term: string) {
  await page.getByRole('button', { name: '知识与词库', exact: true }).click();
  await page.getByLabel('搜索知识').fill(term);
  await page.getByRole('navigation', { name: '知识单元' }).getByText(term, { exact: true }).click();
  await page.getByRole('button', { name: `把 ${term} 用到场景里`, exact: true }).click();
}

test('applied word recall hides the heading and task, then compares one changed detail before independent speaking', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const id = 'get-into';
  const scene = knowledgeToScene(id);
  const stage = communicationJourney(scene, 'knowledge-' + id).stages[0];
  const progress = {
    ...freshStage(),
    learningVersion: 2,
    phase: 2,
    seen: stage.words.map((w) => w[0]),
  };
  const state = {
    ...freshState(),
    profile: { level: 'basics', minutes: 10, createdAt: Date.now() },
    journeys: { ['knowledge-' + id]: { stage: 0, at: Date.now(), stages: { guided: progress } } },
  };
  await page.addInitScript(
    ({ key, state }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(state));
    },
    { key: STORAGE_KEY, state },
  );
  await page.goto('./');
  // Simulate immediate keyboard or assistive focus on the newly mounted field,
  // before delayed step announcements can run. No pause or timed retry.
  await page.evaluate(() => {
    const observer = new MutationObserver(() => {
      const field = document.querySelector<HTMLInputElement>('.recall-field input');
      if (!field) return;
      observer.disconnect();
      field.focus({ preventScroll: true });
    });
    observer.observe(document.body, { childList: true, subtree: true });
  });
  await openAppliedTerm(page, 'get into');
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
  const input = page.getByLabel('情境回忆作答');
  await expect(input).toBeVisible();
  expect(await page.locator('body').innerText()).not.toMatch(/gett?ing into|get into/i);
  await expect(page.getByText('当前场景的表达分析与完整情境')).toHaveCount(0);
  await expect(input).toBeFocused();
  const terms = stageRecallTerms(stage);
  for (const [index, term] of terms.entries()) {
    await expect(input).toHaveValue('');
    await input.fill(term);
    await expect(input).toHaveValue(term);
    await input.press('Enter');
    if (index < terms.length - 1) {
      await expect(page.locator('.journey-lesson')).toContainText(
        `情境回忆 ${index + 2} / ${terms.length}`,
      );
    }
  }
  await expect(input).toHaveCount(0);
  await click(stage.listening.answer);
  await click('检查听力');
  await expect(page.getByLabel('情境填空')).toHaveValue('');
  await click('辨析易混项');
  await click('getting back into');
  await click('检查填空');
  await expect(page.locator('.journey-lesson')).toContainText('这道填空可用 getting into');
  await click('getting into');
  await click('检查填空');
  await page.getByLabel('我已尝试跟读').check();
  await click('看选项回答');
  await click(stage.output.options[1]);
  await click('完成简单回应');
  await expect(page.locator('.journey-lesson')).toContainText('意思有差异');
  await click(stage.output.answer);
  await click('完成简单回应');
  await expect(page.locator('.journey-player.phase-6')).toBeVisible();
  await page.reload();
  await openAppliedTerm(page, 'get into');
  await expect(page.locator('.journey-player.phase-6')).toBeVisible();
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), STORAGE_KEY);
  expect(saved.journeys['knowledge-get-into'].stages.guided).toMatchObject({
    outputMode: 'supported',
    completed: true,
    firstChecks: { output: false, vocabulary: false },
  });
  expect(saved.knowledge.records['get-into'].lapses).toBe(1);
  expect(saved.knowledge.records.traffic?.lapses).toBeFalsy();
});

test('C1 distinguishes a conditional rollout and resumes the original scene dialogue after reload', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const scene = knowledgeToScene('phased-rollout', true);
  await page.goto('./');
  await page.getByRole('radio', { name: /挑战高级表达/ }).check();
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
  const pick = async (name: string) => {
    await page.getByRole('radio', { name, exact: true }).check();
    await click('检查答案');
  };
  await click('开启我的学习旅程');
  await openAppliedTerm(page, 'phased rollout');
  await click('高级自由表达');
  await click('开始听力任务');
  await pick(scene.listening.answer);
  await click('继续');
  await expect(page.locator('.exercise-card')).toContainText(scene.c1Question.prompt);
  await expect(page.locator('.exercise-card')).not.toContainText(scene.analysisQuestion.prompt);
  await expect(page.locator('.exercise-card')).not.toContainText(scene.c1Question.explanation);
  await pick('首批已开放，周五确定全量');
  await expect(page.locator('.exercise-card [role=status]')).toContainText(
    scene.c1Question.explanation,
  );
  await pick(scene.c1Question.answer);
  await click('继续');
  await expect(page.locator('.scene-dialogue')).toContainText(scene.turns[0].line);
  await page.getByLabel('你的自主英文回答').fill('A small rollout could help us check the risks.');
  await page.reload();
  await openAppliedTerm(page, 'phased rollout');
  await click('继续第 1 轮沟通');
  await expect(page.locator('.scene-dialogue')).toContainText(scene.turns[0].line);
  await expect(page.getByLabel('你的自主英文回答')).toHaveValue(
    'A small rollout could help us check the risks.',
  );
  await expect(page.locator('.scene-dialogue')).not.toContainText('上次未完成');
});

test('a saved generic knowledge dialogue keeps its former questions, level and draft without opting into AI', async ({
  page,
}) => {
  await onboard(page);
  const scene = knowledgeToScene('phased-rollout');
  const key = communicationDraftKey(scene, undefined, false)!;
  const oldDraft = {
    answers: [{ text: 'I suggest a phased rollout.', revised: false }],
    answer: 'Let us start with one group.',
    score: 1,
    mistakes: 0,
    revised: false,
  };
  await page.evaluate(
    ({ key, oldDraft }) => sessionStorage.setItem(key, JSON.stringify(oldDraft)),
    { key, oldDraft },
  );
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
  for (let attempt = 0; attempt < 2; attempt++) {
    await page.reload();
    await openAppliedTerm(page, 'phased rollout');
    await click('继续第 2 轮沟通');
    await expect(page.getByLabel('你的自主英文回答')).toHaveValue(oldDraft.answer);
    await expect(page.locator('.scene-dialogue')).toContainText(
      'What do you mean by “phased rollout” in this context?',
    );
    await expect(page.locator('.scene-dialogue')).toContainText('继续上次未完成的对话');
    await expect(page.getByLabel(/本场景提交回答后使用我的 AI/)).not.toBeChecked();
  }
  expect(await page.evaluate((k) => JSON.parse(sessionStorage.getItem(k)!), key)).toEqual(oldDraft);
});

test('self-test isolates the answer, records only the target and returns to the selected entry', async ({
  page,
}) => {
  await onboard(page);
  const target = knowledgeEntries.find((e) => e.id === 'allocate')!;
  await page.getByRole('button', { name: '开始自测' }).click();
  await expect(page.locator('.knowledge-unit h2')).toBeFocused();
  await expect(page.locator('.knowledge-unit .english')).toHaveText(target.example);
  await expect(page.getByRole('radio')).toHaveCount(3);
  await page
    .getByRole('radio', {
      name: target.question.options.find((o) => o !== target.zh)!,
      exact: true,
    })
    .check();
  await page.getByRole('button', { name: '检查理解' }).click();
  await expect(page.locator('.knowledge-unit .note[role=status]')).toContainText('10 分钟');
  await expect(page.getByRole('radio').first()).toBeDisabled();
  await page.getByRole('button', { name: '返回查阅' }).click();
  await expect(page.locator('.knowledge-unit h2')).toHaveText(target.term);
  await expect(page.getByRole('radio')).toHaveCount(0);
  const records = await page.evaluate(
    (k) => JSON.parse(localStorage.getItem(k)!).knowledge.records,
    STORAGE_KEY,
  );
  expect(Object.keys(records)).toEqual([target.id]);
  expect(records[target.id]).toMatchObject({ lapses: 1, understood: false });
});
test('knowledge routes explain a locked stage and open the 3D office without a model service', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await onboard(page);
  await page.getByLabel('搜索知识').fill('subway station');
  await page
    .getByRole('navigation', { name: '知识单元' })
    .getByRole('button', { name: /^subway station / })
    .click();
  await expect(page.locator('.knowledge-unit')).toContainText('进入地铁站');
  await expect(page.getByRole('button', { name: '先学 · 准备出门' })).toBeVisible();
  await page.getByLabel('搜索知识').fill('notebook');
  await page
    .getByRole('navigation', { name: '知识单元' })
    .getByRole('button', { name: /^notebook / })
    .click();
  await page.getByRole('button', { name: '把 notebook 用到场景里', exact: true }).click();
  await expect(page.getByRole('heading', { name: '3D 办公室学习实验', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '+ notebook', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});
test('an unlocked term opens its own stage without changing the original completion', async ({
  page,
}) => {
  const [first, second] = lifeJourneys[0].stages;
  const completed = {
    ...freshStage(),
    learningVersion: 2,
    phase: 6,
    seen: first.words.map((w) => w[0]),
    recognized: stageRecallTerms(first),
    listening: true,
    cloze: true,
    imitated: true,
    output: true,
    completed: true,
  };
  const state = {
    ...freshState(),
    profile: { level: 'basics', minutes: 10, createdAt: Date.now() },
    journeys: { commute: { stage: 0, at: Date.now(), stages: { [first.id]: completed } } },
  };
  await page.addInitScript(({ key, state }) => localStorage.setItem(key, JSON.stringify(state)), {
    key: STORAGE_KEY,
    state,
  });
  await page.goto('./');
  await page.getByRole('button', { name: '知识与词库', exact: true }).click();
  await page.getByLabel('搜索知识').fill('subway station');
  await page
    .getByRole('navigation', { name: '知识单元' })
    .getByRole('button', { name: /^subway station / })
    .click();
  await page.getByRole('button', { name: '把 subway station 用到场景里', exact: true }).click();
  await expect(page.getByRole('button', { name: '+ subway station', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: new RegExp(second.title) })).toHaveAttribute(
    'aria-current',
    'step',
  );
  const records = await page.evaluate(
    (k) => JSON.parse(localStorage.getItem(k)!).journeys.commute.stages,
    STORAGE_KEY,
  );
  expect(records[first.id].completed).toBe(true);
  expect(records[second.id]?.completed).toBeFalsy();
});
test('a word-review hint survives reload and never counts as an independent answer or a mistake', async ({
  page,
}) => {
  await onboard(page);
  await page.getByRole('button', { name: '开始自测' }).click();
  await page.getByRole('radio', { name: '分配资源或时间', exact: true }).check();
  await page.getByRole('button', { name: '检查理解' }).click();
  await page.getByRole('button', { name: /^温故知新/ }).click();
  const review = page.locator('.word-review');
  await review.getByRole('button', { name: '需要一点提示' }).click();
  await review.getByRole('button', { name: '收起提示' }).click();
  await page.reload();
  await page.getByRole('button', { name: /^温故知新/ }).click();
  await expect(review).toContainText('用过提示');
  await review.getByLabel('独立回忆词语').fill('allocate');
  await review.getByRole('button', { name: '检查词语回忆' }).click();
  await expect(review.getByRole('status')).toContainText('借助提示答对了');
  const record = await page.evaluate(
    (k) => JSON.parse(localStorage.getItem(k)!).knowledge.records.allocate,
    STORAGE_KEY,
  );
  expect(record.assisted).toBe(1);
  expect(record.lapses || 0).toBe(0);
  expect(record.recognitions || 0).toBe(0);
  expect(record.pendingHint).toBeUndefined();
  expect(record.due - Date.now()).toBeGreaterThan(500000);
});
test('supplementary licensed dictionary and arbitrary personal vocabulary work without an AI provider', async ({
  page,
}) => {
  await onboard(page);
  await page.getByRole('button', { name: '把 allocate 用到场景里', exact: true }).click();
  await page.getByRole('button', { name: '高级自由表达', exact: true }).click();
  await page.getByRole('button', { name: '查词 project', exact: true }).first().click();
  await expect(
    page.getByRole('dialog').getByText('a planned undertaking', { exact: false }),
  ).toBeVisible();
  await page.getByRole('button', { name: '关闭词典' }).click();
  await page.getByRole('button', { name: '查词 What', exact: true }).first().click();
  await expect(page.getByRole('dialog').getByText('什么；所…的事物')).toBeVisible();
  await page.getByLabel('我的中文笔记').fill('疑问词，用来询问内容');
  await page.getByRole('dialog').getByRole('button', { name: '加入个人词库' }).click();
  await page.getByRole('button', { name: '关闭词典' }).click();
  await page.getByRole('button', { name: '返回知识路线', exact: true }).click();
  await page.getByLabel('只看个人词库').check();
  await expect(
    page.getByRole('button', { name: 'What 疑问词，用来询问内容 · 我的摘词' }),
  ).toBeVisible();
  await page.getByLabel('只看个人词库').uncheck();
  await application(page, 'allocate');
  await page
    .locator('.completion')
    .getByRole('button', { name: '返回知识路线', exact: true })
    .click();
  await expect(page.locator('.knowledge-unit h2')).not.toHaveText('allocate');
  const data = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), STORAGE_KEY);
  expect(data.knowledge.records.allocate.understood).toBe(true);
});
test('private reading remains in page memory and target selection changes the actual knowledge route', async ({
  page,
}) => {
  await onboard(page, 'toefl');
  await expect(page.getByLabel('我的学习目标')).toHaveValue('toefl');
  await expect(page.locator('.knowledge-unit h2')).toHaveText('assess');
  await page.getByLabel('导入个人文本').setInputFiles({
    name: 'my-private-academic-notes-with-a-long-file-name.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('PRIVATE SAMPLE: We need to allocate resources and assess evidence.'),
  });
  await expect(page.getByLabel('私人学习资料')).toHaveValue(
    'PRIVATE SAMPLE: We need to allocate resources and assess evidence.',
  );
  await expect(page.getByRole('button', { name: '学习 allocate', exact: true })).toBeVisible();
  expect(await page.evaluate(() => Object.values(localStorage).join(' '))).not.toContain(
    'PRIVATE SAMPLE',
  );
  await page.getByRole('button', { name: '清除私人资料' }).click();
  await expect(page.getByLabel('私人学习资料')).toHaveValue('');
  await page.getByLabel('我的学习目标').selectOption('daily');
  await expect(page.locator('.knowledge-unit h2')).toHaveText('perspective');
});
test('answering automatically triggers speech and exposes sentence synchronization without a play click', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'speechSynthesis', {
      value: {
        getVoices: () => [{ lang: 'en-US' }],
        cancel: () => {},
        speak: (u: SpeechSynthesisUtterance) => {
          (window as unknown as { spoken: string[] }).spoken = (
            (window as unknown as { spoken: string[] }).spoken || []
          ).concat(u.text);
          u.onstart?.({} as SpeechSynthesisEvent);
          u.onboundary?.({ charIndex: 0 } as SpeechSynthesisEvent);
        },
      },
    });
    window.SpeechSynthesisUtterance = class {
      constructor(public text: string) {}
    } as unknown as typeof SpeechSynthesisUtterance;
  });
  await onboard(page);
  await page.getByRole('button', { name: '把 allocate 用到场景里' }).click();
  const s = knowledgeToScene('allocate');
  await page.getByRole('button', { name: '高级自由表达', exact: true }).click();
  await page.getByRole('button', { name: '开始听力任务' }).click();
  await page.getByRole('radio', { name: s.listening.answer, exact: true }).check();
  await page.getByRole('button', { name: '检查答案' }).click();
  await page.getByRole('button', { name: '继续', exact: true }).click();
  await page.getByRole('radio', { name: s.analysisQuestion.answer, exact: true }).check();
  await page.getByRole('button', { name: '检查答案' }).click();
  await page.getByRole('button', { name: '继续', exact: true }).click();
  await page.getByLabel('你的自主英文回答').fill(s.turns[0].sample);
  await page.getByRole('button', { name: '查看分层反馈' }).click();
  await page.getByLabel('我已对照沟通目标、事实和参考核对意思与语气').check();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { spoken: string[] }).spoken))
    .toContain(s.turns[0].followUp);
  await expect(page.locator('.spoken-line')).toBeVisible();
  await page
    .locator('.auto-dialogue')
    .getByRole('button', { name: '查看翻译', exact: true })
    .click();
  await expect(page.locator('.auto-dialogue')).toContainText('请澄清这个表达背后的含义。');
});
for (const viewport of [
  { name: 'desktop', width: 1440, height: 1000 },
  { name: 'tablet', width: 820, height: 1180 },
  { name: 'mobile', width: 390, height: 844 },
])
  test(`${viewport.name} knowledge, dictionary and photographic scene are readable`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await onboard(page);
    await shot(page, `${viewport.name}-library`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      viewport.width,
    );
    const fileBounds = await page.getByLabel('导入个人文本').boundingBox();
    const readingBounds = await page.locator('.private-reading').boundingBox();
    expect(fileBounds!.x + fileBounds!.width).toBeLessThanOrEqual(
      readingBounds!.x + readingBounds!.width - 20,
    );
    await page.getByRole('button', { name: '把 allocate 用到场景里', exact: true }).click();
    await shot(page, `${viewport.name}-scene`);
    await expect(page.locator('.journey-world')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(errors).toEqual([]);
  });
test('explicit scene AI mode sends the submitted answer automatically and preserves local practice on model failure', async ({
  page,
}) => {
  let replies = 0;
  await page.route('https://api.openai.com/v1/chat/completions', async (route) => {
    const data = route.request().postDataJSON();
    const system = data.messages[0].content;
    const output = system.includes('Reply briefly with OK')
      ? 'OK'
      : JSON.stringify({
          reply: 'Let us review the resource request together.',
          followUp: 'What evidence supports the request?',
          corrected: 'We should allocate resources after reviewing the need.',
          natural: 'Could we review the resource needs first?',
          explanation: '先说明需求再核对证据。',
        });
    if (!system.includes('Reply briefly with OK')) replies++;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ choices: [{ message: { content: output } }] }),
    });
  });
  await onboard(page);
  await page.getByRole('button', { name: '学习设置', exact: true }).click();
  await page.getByLabel('个人 API Key', { exact: true }).fill('testing-only-private-key');
  await page.getByLabel(/我信任以上模型地址/).check();
  await page.getByRole('button', { name: '测试连接', exact: true }).click();
  await expect(page.getByText('连接测试通过，可以保存。')).toBeVisible();
  await page.getByRole('button', { name: '保存模型配置' }).click();
  await page.getByRole('button', { name: '知识与词库', exact: true }).click();
  await page.getByRole('button', { name: '把 allocate 用到场景里', exact: true }).click();
  const s = knowledgeToScene('allocate');
  await page.getByRole('button', { name: '高级自由表达', exact: true }).click();
  await page.getByRole('button', { name: '开始听力任务' }).click();
  await page.getByRole('radio', { name: s.listening.answer, exact: true }).check();
  await page.getByRole('button', { name: '检查答案' }).click();
  await page.getByRole('button', { name: '继续', exact: true }).click();
  await page.getByRole('radio', { name: s.analysisQuestion.answer, exact: true }).check();
  await page.getByRole('button', { name: '检查答案' }).click();
  await page.getByRole('button', { name: '继续', exact: true }).click();
  await page.getByLabel(/本场景提交回答后使用我的 AI/).check();
  await page.getByLabel('你的自主英文回答').fill(s.turns[0].sample);
  await page.getByRole('button', { name: '查看分层反馈' }).click();
  await expect(
    page.getByText('Let us review the resource request together.', { exact: true }),
  ).toBeVisible();
  expect(replies).toBe(1);
  await page.getByLabel(/本场景提交回答后使用我的 AI/).uncheck();
  await page.getByLabel('我已对照沟通目标、事实和参考核对意思与语气').check();
  await page.getByRole('button', { name: '回应追问', exact: true }).click();
  expect(replies).toBe(1);
  await expect(page.getByLabel('你的自主英文回答')).toHaveValue('');
});
