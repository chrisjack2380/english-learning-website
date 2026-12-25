import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { stageRecallTerms } from '../src/context-practice';
import { freshStage } from '../src/journey-learning';
import { lifeJourneys } from '../src/life-content';
import { finishLesson, freshState, STORAGE_KEY, type LearningState } from '../src/learning';

const state: LearningState = {
  ...freshState(),
  profile: { level: 'beginner', minutes: 10, createdAt: Date.now() },
};
async function openWith(page: Page, record: LearningState | string) {
  await page.addInitScript(
    ({ key, raw }) => {
      if (localStorage.getItem(key) === null) localStorage.setItem(key, raw);
    },
    { key: STORAGE_KEY, raw: typeof record === 'string' ? record : JSON.stringify(record) },
  );
  await page.goto('./');
}
const stored = (page: Page) => page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY);

test('protected storage survives temporary learning until a valid import is confirmed', async ({
  page,
}) => {
  const broken = '{broken progress';
  await openWith(page, broken);
  await expect(page.getByRole('alert')).toContainText('已暂停保存');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出原始记录' }).click();
  expect(await readFile(await (await download).path(), 'utf8')).toBe(broken);
  await page.getByRole('button', { name: '开启我的学习旅程' }).click();
  await page.getByRole('button', { name: '学习设置', exact: true }).click();
  await page.getByRole('button', { name: '30 分钟 沉浸学习' }).click();
  expect(await stored(page)).toBe(broken);
  const file = page.getByLabel('导入学习备份文件');
  const importState = () =>
    file.setInputFiles({
      name: 'restored.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(state)),
    });
  // Reading File.text() completes after setInputFiles. Wait for each
  // confirmation and the form reset before registering the next decision.
  async function respondToImport(confirm: boolean) {
    const decision = page.waitForEvent('dialog').then(async (dialog) => {
      const message = dialog.message();
      if (confirm) await dialog.accept();
      else await dialog.dismiss();
      expect(message).toContain('确认替换');
    });
    await Promise.all([decision, importState()]);
    await expect(file).toHaveValue('');
  }
  await respondToImport(false);
  expect(await stored(page)).toBe(broken);
  await respondToImport(true);
  await expect(page.getByText('备份已导入，学习进度已恢复。')).toBeVisible();
  await expect.poll(async () => JSON.parse((await stored(page))!).profile.minutes).toBe(10);
  await page.reload();
  await expect(page.getByRole('button', { name: '开始今天的学习' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('replaying the first stage leaves the third accessible and reloadable', async ({ page }) => {
  const [first, second, third] = lifeJourneys[0].stages;
  const complete = (s: typeof first) => ({
    ...freshStage(),
    learningVersion: 2 as const,
    phase: 6,
    completed: true,
    output: true,
    listening: true,
    cloze: true,
    imitated: true,
    seen: s.words.map((w) => w[0]),
    recognized: stageRecallTerms(s),
    hinted: [stageRecallTerms(s)[0]],
    outputText: 'My previous answer.',
  });
  await openWith(page, {
    ...state,
    journeys: {
      commute: {
        stage: 1,
        at: Date.now(),
        stages: {
          [first.id]: complete(first),
          [second.id]: complete(second),
        },
      },
    },
  });
  await page.getByRole('button', { name: '开始今天的学习' }).click();
  const stages = page.getByLabel('生活过程阶段');
  await stages.getByRole('button', { name: new RegExp(first.title) }).click();
  await page.getByRole('button', { name: '再练这一阶段' }).click();
  await stages.getByRole('button', { name: new RegExp(third.title) }).click();
  await expect.poll(async () => JSON.parse((await stored(page))!).journeys.commute.stage).toBe(2);
  const saved = JSON.parse((await stored(page))!).journeys.commute.stages[first.id];
  expect(saved.completed).toBe(true);
  expect(saved.outputText).toBe('My previous answer.');
  expect(saved.replay).toMatchObject({ completed: false, phase: 0 });
  expect(saved.replay.hinted).toBeUndefined();
  expect(saved.replay.outputText).toBeUndefined();
  await page.reload();
  await expect(page.getByRole('button', { name: '开始今天的学习' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('early course practice preserves the scheduled date across repeated rounds', async ({
  page,
}) => {
  const ready = finishLesson(state, 'hello', 3, 0);
  await openWith(page, ready);
  await page.getByRole('button', { name: '温故知新', exact: true }).click();
  for (let round = 0; round < 3; round++) {
    await page.getByRole('button', { name: '提前巩固已学知识' }).click();
    await page.getByLabel('你的英文回答').fill('Nice to meet you, too.');
    await page.getByRole('button', { name: '检查答案', exact: true }).click();
    await page.getByRole('button', { name: '继续', exact: true }).click();
    await expect(page.getByText(/未到期的课程保留原复习日期/)).toBeVisible();
    expect(JSON.parse((await stored(page))!).skills.hello).toEqual(ready.skills.hello);
  }
});

test('the knowledge route can return or retry without losing the current session', async ({
  page,
}) => {
  const chunk = /\/(?:pages\/Knowledge\.tsx|assets\/Knowledge-[^/]+\.js)(?:\?.*)?$/;
  // Vite may preload and then import the same chunk. Hold the outage across both requests.
  let offline = true;
  let blocked = 0;
  await page.route(chunk, (route) => {
    if (!offline) return route.continue();
    blocked++;
    return route.fulfill({ status: 503, contentType: 'application/javascript', body: '' });
  });
  await openWith(page, state);
  await page.getByRole('button', { name: '知识与词库', exact: true }).click();
  await expect(page.getByRole('button', { name: '返回学习空间', exact: true })).toBeVisible();
  expect(blocked).toBeGreaterThan(0);
  const initial = blocked;
  const retry = page.getByRole('button', { name: '重试加载知识与词库' });
  await retry.click();
  await expect(retry).toBeVisible();
  expect(blocked).toBeGreaterThan(initial);
  offline = false;
  await page.getByRole('button', { name: '重试加载知识与词库' }).click();
  await expect(page.getByLabel('搜索知识')).toBeVisible();
  expect(JSON.parse((await stored(page))!).profile).toEqual(state.profile);
});
