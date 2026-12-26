import { test, expect, type Page } from '@playwright/test';
import { STORAGE_KEY, finishLesson, freshState } from '../src/learning';
import { freshKnowledge, recordKnowledge } from '../src/knowledge-learning';
import { lifeJourneys } from '../src/life-content';
import { freshStage } from '../src/journey-learning';
import { stageRecallTerms } from '../src/context-practice';
import { sentenceFrame } from '../src/components/SentenceFrame';
import { evidenceDir } from './evidence';

const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
const click = async (p: Page, name: string) => btn(p, name).click();
const review = async (p: Page) => p.getByRole('button', { name: /^温故知新/ }).click();
const read = async (p: Page) =>
  p.evaluate((key) => JSON.parse(localStorage.getItem(key)!), STORAGE_KEY);
const base = {
  ...freshState(),
  profile: { level: 'beginner' as const, minutes: 10 as const, createdAt: Date.now() },
};
async function seed(p: Page, state: unknown) {
  await p.addInitScript(
    ({ key, data }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, data);
    },
    { key: STORAGE_KEY, data: JSON.stringify(state) },
  );
  await p.goto('./');
  await expect(btn(p, '开始今天的学习')).toBeVisible();
}
const remember = (id = 'wake-up') => ({
  ...base,
  knowledge: recordKnowledge(freshKnowledge(), id, 'understand', '', Date.now() - 1000),
});
const shot = async (p: Page, name: string) => {
  await expect
    .poll(() => p.evaluate(() => document.documentElement.scrollWidth - innerWidth))
    .toBeLessThanOrEqual(1);
  await p.screenshot({ path: evidenceDir + '/recall-' + name + '.png', animations: 'disabled' });
};
test('review requires retrieval first, contrasts confusable verbs and rotates peers after a short review', async ({
  page,
}) => {
  await page.clock.install();
  await seed(page, remember());
  await review(page);
  const word = page.locator('.word-review');
  const choices = word.getByRole('group', { name: '词语复习选项' });
  await expect(word).not.toContainText(/wake up|get up|stay up/i);
  await expect(choices).toHaveCount(0);
  await expect(btn(page, '检查词语回忆')).toBeDisabled();
  await shot(page, 'blind');
  await click(page, '辨析易混项');
  await expect(choices).toBeVisible();
  await click(page, '需要一点提示');
  await expect(choices).toHaveCount(0);
  await expect(word).toContainText('w… u…');
  await click(page, '辨析易混项');
  await expect(word).not.toContainText('w… u…');
  const before = await choices.getByRole('button').allTextContents();
  expect([...before].sort()).toEqual(['get up', 'stay up', 'wake up']);
  await click(page, 'get up');
  await click(page, '检查词语回忆');
  await expect(word.getByRole('status')).toContainText('起床离开床铺');
  await expect(word.getByRole('status')).toContainText('醒来');
  await shot(page, 'contrast');
  await click(page, '继续词语复习');
  await expect(word).toContainText('再练 1');
  const record = (await read(page)).knowledge.records['wake-up'];
  expect(record).toMatchObject({ lapses: 1, interval: 0 });
  await page.clock.fastForward(605000);
  await page.reload();
  await review(page);
  await click(page, '辨析易混项');
  const after = await choices.getByRole('button').allTextContents();
  expect(after).toContain('get up');
  expect(after).not.toContain('stay up');
  expect(record.confusedWith).toBe(0);
  expect(after.indexOf('wake up')).not.toBe(before.indexOf('wake up'));
  await click(page, 'wake up');
  await click(page, '检查词语回忆');
  await expect(word).toContainText('看选项后辨认正确');
  const chosen = (await read(page)).knowledge.records['wake-up'];
  expect(chosen).toMatchObject({ assisted: 1, lapses: 1, selections: 1, interval: 0 });
  expect(chosen.recalls).toBeUndefined();
  expect(chosen.confusedWith).toBe(0);
  await page.clock.fastForward(605000);
  await page.reload();
  await review(page);
  await page.getByLabel('独立回忆词语').fill('wake up');
  await click(page, '检查词语回忆');
  await expect(word).toContainText('独立回忆正确');
  expect((await read(page)).knowledge.records['wake-up'].confusedWith).toBeUndefined();
  expect((await read(page)).knowledge.records['wake-up']).toMatchObject({
    recalls: 1,
    selections: 1,
    interval: 1,
  });
});
test('a full-sentence recall can start with one chunk before an assisted resubmission', async ({
  page,
}) => {
  const term = 'I am running late.';
  const id = 'i-am-running-late';
  await seed(page, remember(id));
  await review(page);
  const task = page.locator('.word-review');
  await expect(task).not.toContainText(term);
  await click(page, '用句框搭一句');
  const frame = sentenceFrame(term)!;
  const missing = task.getByLabel('补出句中缺少的部分');
  await missing.fill(frame.missing);
  await click(page, '辨析易混项');
  await expect(missing).toBeHidden();
  await click(page, '返回填写');
  await expect(missing).toHaveValue(frame.missing);
  await missing.press('Enter');
  await expect(task.getByLabel('独立回忆词语')).toHaveValue(term);
  await click(page, '检查词语回忆');
  await expect(task).toContainText('借助提示答对');
  const progress = (await read(page)).knowledge.records[id];
  expect(progress.assisted).toBe(1);
  expect(progress.recalls).toBeUndefined();
});

test('a hint followed by a reload is not credited as unaided, and inflected answers remain valid', async ({
  page,
}) => {
  await page.setViewportSize({ width: 350, height: 780 });
  await seed(page, remember('miss-the-train'));
  await review(page);
  await click(page, '需要一点提示');
  await expect(page.locator('.phrase-highlight')).toContainText('m… t… t…');
  await shot(page, 'mobile-hint');
  await page.reload();
  await review(page);
  await expect(page.locator('.word-review')).toContainText('已用过提示或选项');
  await click(page, '辨析易混项');
  const forms = await page
    .getByRole('group', { name: '词语复习选项' })
    .getByRole('button')
    .allTextContents();
  expect([...forms].sort()).toEqual([
    'caught the train',
    'missed the train',
    'took the wrong train',
  ]);
  await click(page, '返回填写');
  await page.getByLabel('独立回忆词语').fill('Missed the train.');
  await click(page, '检查词语回忆');
  await expect(page.locator('.word-review')).toContainText('借助提示答对');
  const record = (await read(page)).knowledge.records['miss-the-train'];
  expect(record).toMatchObject({ assisted: 1, interval: 0 });
  expect(record.recalls).toBeUndefined();
});
test('word lookups explain everyday forms and phrases at the clicked location while unknown words stay honest', async ({
  page,
}) => {
  await seed(page, base);
  await click(page, '知识与词库');
  const dialog = page.getByRole('dialog');
  await page.getByLabel('私人学习资料').fill('Check before you check in. What did you order?');
  const snippet = page.locator('.reading-preview');
  await snippet.getByRole('button', { name: '查词 Check', exact: true }).click();
  await expect(dialog).not.toContainText('这几个词连起来看');
  await click(page, '关闭词典');
  await snippet.getByRole('button', { name: '查词 check', exact: true }).click();
  await expect(dialog).toContainText('这几个词连起来看');
  await expect(dialog).toContainText('办理入住或值机');
  await shot(page, 'phrase');
  await click(page, '查看搭配用法');
  await expect(dialog.locator('h2')).toHaveText(/check in/i);
  await page.keyboard.press('Escape');
  await expect(snippet.getByRole('button', { name: '查词 check', exact: true })).toBeFocused();
  await snippet.getByRole('button', { name: '查词 What', exact: true }).click();
  await expect(dialog).toContainText('什么');
  await click(page, '关闭词典');
  for (const [key, meaning] of [
    ['ordered', '点过的'],
    ['meetings', '会议'],
    ['context', '上下文'],
    ['fewer', '更少的'],
    ['comparison', '对照'],
    ['used to', '被用来'],
    ['constructor', '本地词典暂未收录'],
  ]) {
    await page.getByLabel('搜索知识').fill(key);
    await click(page, '查词典 · ' + key);
    await expect(dialog).toContainText(meaning);
    await click(page, '关闭词典');
    await expect(btn(page, '查词典 · ' + key)).toBeFocused();
  }
  expect(JSON.stringify(await read(page))).not.toContain('Check before you');
});
test('system review sentence frame is optional and remembers assistance even after reload', async ({
  page,
}) => {
  await seed(page, finishLesson(base, 'hello', 1, 1, Date.now() - 1000));
  await review(page);
  const exercise = page.locator('.exercise-card');
  await expect(exercise).not.toContainText('Nice to meet you, too.');
  await click(page, '用句框搭一句');
  await page.getByLabel('补出句中缺少的部分').fill('to meet');
  await click(page, '带到回答里继续修改');
  await expect(page.getByLabel('你的英文回答')).toHaveValue('Nice to meet you, too.');
  await page.reload();
  await review(page);
  await expect(exercise).toContainText('本题已经借助提示');
  await page.getByLabel('你的英文回答').fill('Nice to meet you, too.');
  await click(page, '检查答案');
  await click(page, '继续');
  expect((await read(page)).skills.hello).toMatchObject({
    status: 'review',
    interval: 0,
    correctReviews: 0,
  });
  await expect(page.getByText(/借助或重试的知识/)).toBeVisible();
});
test('commute uses a sentence frame, preserves first evidence and offers a later standalone response without the solution', async ({
  page,
}) => {
  test.setTimeout(65000);
  await page.clock.install();
  await page.goto('./');
  await click(page, '开启我的学习旅程');
  await click(page, '开始今天的学习');
  const stage = lifeJourneys[0].stages[0],
    lesson = page.locator('.journey-lesson');
  for (const [term] of stage.words) await click(page, '+ ' + term);
  await click(page, '学习词汇与表达');
  await click(page, '开始情境回忆');
  await expect(page.locator('.world-word-elements')).toHaveCount(0);
  await expect(lesson).not.toContainText('wake up');
  for (const term of stageRecallTerms(stage)) {
    await page.getByLabel('情境回忆作答').fill(term);
    await click(page, '理解并继续');
  }
  await click(page, stage.listening.answer);
  await click(page, '检查听力');
  await expect(lesson.getByRole('group', { name: '填空词库' })).toHaveCount(0);
  await click(page, '辨析易混项');
  await expect(lesson).not.toContainText('g… r…');
  await shot(page, 'cloze-choice');
  await click(page, '看首字母');
  await expect(lesson.getByRole('group', { name: '填空词库' })).toHaveCount(0);
  await expect(lesson).toContainText('g… r…');
  await click(page, '辨析易混项');
  await expect(lesson).not.toContainText('g… r…');
  await expect(lesson.getByRole('group', { name: '填空词库' }).getByRole('button')).toHaveCount(3);
  await click(page, stage.cloze.answer);
  await click(page, '检查填空');
  await page.getByLabel('我已尝试跟读').check();
  await expect(lesson).not.toContainText(stage.output.answer);
  await click(page, '用句框搭一句');
  await page.getByLabel('补出句中缺少的部分').fill('a few more');
  await shot(page, 'frame');
  await click(page, '带到回答里继续修改');
  await expect(page.getByLabel('我的简单回应')).toHaveValue(stage.output.answer);
  await click(page, '查看表达反馈');
  await click(page, '完成简单回应');
  const done = (await read(page)).journeys.commute.stages['leave-home'];
  expect(done).toMatchObject({
    completed: true,
    outputHinted: true,
    firstChecks: { output: false, vocabulary: false },
  });
  await click(page, '返回学习空间');
  await page.clock.fastForward(620000);
  await page.reload();
  await page.getByRole('button', { name: /再练一句 · 准备出门/ }).click();
  const task = page.locator('.response-review');
  await expect(task).not.toContainText(stage.output.answer);
  await task.getByLabel('试着回应').fill('Can you give me two more minutes?');
  await click(page, '核对这句回应');
  await expect(task).toContainText('独立写出了');
  await click(page, '完成回应复习');
  await expect(page.getByRole('status').filter({ hasText: '这一轮的回应已记录' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '场景词语复习' })).toBeVisible();
  const after = (await read(page)).journeys.commute.stages['leave-home'];
  expect(after.outputText).toBe(done.outputText);
  expect(after.outputPractice.result).toBe('reviewed');
  expect(after.outputDue).toBeUndefined();
});
test('new station transfer recalls another goal without displaying the model in the background', async ({
  page,
}) => {
  const journey = lifeJourneys[0];
  const stages = Object.fromEntries(
    journey.stages.slice(0, 2).map((s) => [
      s.id,
      {
        ...freshStage(),
        phase: 6,
        completed: true,
        output: true,
        cloze: true,
        listening: true,
        imitated: true,
        learningVersion: 2,
        seen: s.words.map((w) => w[0]),
        recognized: stageRecallTerms(s),
      },
    ]),
  );
  await seed(page, { ...base, journeys: { commute: { stage: 1, at: Date.now(), stages } } });
  await click(page, '开始今天的学习');
  await page
    .getByLabel('生活过程阶段')
    .getByRole('button', { name: /进入地铁站/ })
    .click();
  await click(page, '换个情境再练');
  await expect(page.locator('.journey-player')).not.toContainText('Which platform do I need?');
  await page.locator('#transfer-input').fill('Which platform should I use?');
  await click(page, '对照我的回应');
  await expect(page.locator('.transfer-feedback')).toContainText('Which platform do I need?');
  // On a cold HTTPS visit the text can be ready before the station image.
  const station = page.locator('.journey-player .journey-world img');
  await expect(station).toBeVisible();
  await expect
    .poll(() => station.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0), {
      timeout: 20000,
    })
    .toBe(true);
  await expect(page.locator('.journey-player .image-loading-note')).toHaveCount(0);
  await shot(page, 'transfer');
});

test('an older personal note stays editable when a new dictionary entry matches, and a full list never evicts a word', async ({
  page,
}) => {
  const words = Array.from({ length: 200 }, (_, i) => ({
    term: i === 0 ? 'ordered' : 'localword' + i,
    context: 'Original context ' + i,
    zh: '我的旧笔记 ' + i,
  }));
  await seed(page, { ...base, knowledge: { ...freshKnowledge(), words } });
  await click(page, '知识与词库');
  const search = page.getByLabel('搜索知识');
  await search.fill('unseenword');
  await click(page, '查词典 · unseenword');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('个人摘词已满 200 条');
  await expect(dialog.getByRole('button', { name: '加入个人词库' })).toBeDisabled();
  await click(page, '关闭词典');
  expect((await read(page)).knowledge.words).toEqual(words);
  await search.fill('ordered');
  await page.getByLabel('只看个人词库').check();
  await click(page, 'ordered 我的旧笔记 0 · 我的摘词');
  await expect(dialog).toContainText('点过的');
  await expect(page.getByLabel('我的中文笔记')).toHaveValue('我的旧笔记 0');
  await page.getByLabel('我的中文笔记').fill('餐厅里点过的菜');
  await click(page, '更新笔记');
  await expect(btn(page, '更新笔记')).toBeDisabled();
  page.once('dialog', (d) => d.dismiss());
  await click(page, '移除摘词');
  await click(page, '关闭词典');
  await page.reload();
  await expect(btn(page, '开始今天的学习')).toBeVisible();
  expect((await read(page)).knowledge.words).toEqual([
    { ...words[0], zh: '餐厅里点过的菜' },
    ...words.slice(1),
  ]);
});

test('course entries and full sentences skip the supplemental English download until needed', async ({
  page,
}) => {
  let downloads = 0;
  page.on('request', (request) => {
    if (request.url().endsWith('/dictionary/wordnet.json')) downloads++;
  });
  await seed(page, base);
  await click(page, '知识与词库');
  for (const [term, marker] of [
    ['allocate', '场景含义与用法'],
    ['An unlisted example', '按单词查看常用义'],
    ['project', 'a planned undertaking'],
    ['project', 'a planned undertaking'],
  ]) {
    await page.getByLabel('搜索知识').fill(term);
    await click(page, '查词典 · ' + term);
    await expect(page.getByRole('dialog')).toContainText(marker);
    await click(page, '关闭词典');
    expect(downloads).toBe(term === 'project' ? 1 : 0);
  }
});

test('a failed lazy lookup can close safely, retry and return focus without sending a note', async ({
  page,
}) => {
  const chunks: string[] = [];
  const part = /\/(?:components\/DictionaryEntry\.tsx|assets\/DictionaryEntry-[^/]+\.js)(?:\?.*)?$/;
  page.on('request', (r) => {
    if (part.test(r.url())) chunks.push(r.url());
  });
  await seed(page, base);
  await click(page, '知识与词库');
  const search = page.getByLabel('搜索知识');
  await search.fill('What');
  expect(chunks).toEqual([]);
  const lookup = btn(page, '查词典 · What');
  let offline = true;
  await page.route(part, (r) =>
    offline
      ? r.fulfill({ status: 503, contentType: 'application/javascript', body: '' })
      : r.continue(),
  );
  await lookup.click();
  await expect(page.getByRole('dialog')).toContainText('词义暂时无法加载');
  await click(page, '关闭词典');
  await expect(lookup).toBeFocused();
  await lookup.click();
  await expect(btn(page, '重试加载词义')).toBeVisible();
  offline = false;
  await click(page, '重试加载词义');
  await expect(page.getByRole('dialog')).toContainText('什么');
  expect(chunks.length).toBeGreaterThan(1);
  expect(chunks.some((href) => new URL(href).searchParams.has('retry'))).toBe(true);
  const after = chunks.length;
  await click(page, '关闭词典');
  await lookup.click();
  await expect(page.getByRole('dialog')).toContainText('什么');
  expect(chunks).toHaveLength(after);
  await page.keyboard.press('Escape');
  await expect(lookup).toBeFocused();
});
