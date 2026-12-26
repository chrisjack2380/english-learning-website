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
  await replaceWith(page, state, false);
  expect(await stored(page)).toBe(broken);
  await replaceWith(page, state);
  await expect(page.getByText('备份已导入，学习进度已恢复。')).toBeVisible();
  expect(JSON.parse((await stored(page))!).profile.minutes).toBe(10);
  await page.reload();
  await expect(page.getByRole('button', { name: '开始今天的学习' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

const sessionKey = 'little-by-little:communication-draft:v1:B2:scene-test';
const inSettings = async (page: Page) => {
  await page.getByRole('button', { name: '学习设置', exact: true }).click();
  await page.evaluate((key) => sessionStorage.setItem(key, 'draft from this session'), sessionKey);
};
const draftIn = (page: Page) => page.evaluate((key) => sessionStorage.getItem(key), sessionKey);
const updated = { ...state, profile: { ...state.profile!, minutes: 30 as const } };
async function replaceWith(page: Page, data: LearningState, confirm = true) {
  const decision = page.waitForEvent('dialog').then(async (dialog) => {
    const message = dialog.message();
    if (confirm) await dialog.accept();
    else await dialog.dismiss();
    expect(message).toContain('确认替换');
  });
  const file = page.getByLabel('导入学习备份文件');
  await Promise.all([
    decision,
    file.setInputFiles({
      name: 'backup.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(data)),
    }),
  ]);
  await expect(file).toHaveValue('');
}

test('failed import and reset keep the saved profile, active settings and session drafts until a successful retry', async ({
  page,
}) => {
  await openWith(page, state);
  await inSettings(page);
  await replaceWith(page, updated, false);
  expect(await draftIn(page)).toBe('draft from this session');
  const before = await stored(page);
  await page.evaluate((key) => {
    const original = Storage.prototype.setItem;
    let denied = 2;
    Storage.prototype.setItem = function (name, value) {
      if (name === key && denied-- > 0) throw new DOMException('full', 'QuotaExceededError');
      return original.call(this, name, value);
    };
  }, STORAGE_KEY);
  await replaceWith(page, updated);
  await expect(page.getByText(/未能写入本机记录/)).toBeVisible();
  await expect(page.getByText(/备份已导入/)).toHaveCount(0);
  const ten = page.getByRole('button', { name: '10 分钟 轻松起步' });
  await expect(ten).toHaveAttribute('aria-pressed', 'true');
  expect(await stored(page)).toBe(before);
  expect(await draftIn(page)).toBe('draft from this session');
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: '清空记录，重新开始' }).click();
  await expect(ten).toHaveAttribute('aria-pressed', 'true');
  expect(await draftIn(page)).toBe('draft from this session');
  expect(await stored(page)).toBe(before);
  await replaceWith(page, updated);
  await expect(page.getByText('备份已导入，学习进度已恢复。')).toBeVisible();
  expect(JSON.parse((await stored(page))!).profile.minutes).toBe(30);
  expect(await draftIn(page)).toBeNull();
  await page.reload();
  await expect(page.getByText('30 分钟计划', { exact: true })).toBeVisible();
  await inSettings(page);
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: '清空记录，重新开始' }).click();
  await expect(page.getByRole('button', { name: '开启我的学习旅程' })).toBeVisible();
  expect(JSON.parse((await stored(page))!).profile).toBeNull();
  expect(await draftIn(page)).toBeNull();
});

test('a second tab changing progress blocks both an import and a reset in the older tab', async ({
  page,
}) => {
  await openWith(page, state);
  await inSettings(page);
  const other = await page.context().newPage();
  await other.goto('./');
  await inSettings(other);
  await other.getByRole('button', { name: '20 分钟 稳步前进' }).click();
  await expect.poll(async () => JSON.parse((await stored(page))!).profile.minutes).toBe(20);
  const current = await stored(other);
  await replaceWith(page, updated);
  await expect(page.getByRole('alert')).toContainText('另一页面已更改');
  await expect(page.getByText(/备份已导入/)).toHaveCount(0);
  expect(await stored(other)).toBe(current);
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: '清空记录，重新开始' }).click();
  await expect(page.getByText(/没有替换本机记录/)).toBeVisible();
  expect(await stored(page)).toBe(current);
  expect(await draftIn(page)).toBe('draft from this session');
  await other.close();
});

test('leaving settings while a backup is being read prevents late replacement', async ({
  page,
}) => {
  await openWith(page, state);
  await inSettings(page);
  const before = await stored(page);
  await page.evaluate(() => {
    const read = File.prototype.text;
    File.prototype.text = async function () {
      await new Promise<void>((resolve) => {
        window.addEventListener('resume-test-read', () => resolve(), { once: true });
        document.documentElement.dataset.testStatus = 'reading';
      });
      const text = await read.call(this);
      document.documentElement.dataset.testStatus = 'read';
      return text;
    };
  });
  const prompts: string[] = [];
  page.on('dialog', (dialog) => {
    prompts.push(dialog.message());
    return dialog.dismiss();
  });
  await page.getByLabel('导入学习备份文件').setInputFiles({
    name: 'test.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(updated)),
  });
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-test-status', 'reading');
  await page.getByRole('button', { name: '今日学习', exact: true }).click();
  await expect(page.getByLabel('导入学习备份文件')).toHaveCount(0);
  await page.evaluate(() => window.dispatchEvent(new Event('resume-test-read')));
  await expect(html).toHaveAttribute('data-test-status', 'read');
  await expect(page.getByText('10 分钟计划', { exact: true })).toBeVisible();
  expect(await stored(page)).toBe(before);
  expect(await draftIn(page)).toBe('draft from this session');
  expect(prompts).toEqual([]);
});

test('a long history and personal notes can be exported and restored beyond the old two MB limit', async ({
  page,
}) => {
  test.setTimeout(90000);
  await openWith(page, state);
  await inSettings(page);
  const long: LearningState = {
    ...updated,
    knowledge: {
      goal: 'daily',
      records: {},
      words: Array.from({ length: 200 }, (_, i) => ({
        term: 'note' + i,
        context: 'a'.repeat(1500),
        zh: '词'.repeat(1500),
      })),
    },
    outputs: Array.from({ length: 100 }, () => ({
      scene: 'greeting' as const,
      at: 10,
      turns: Array.from({ length: 6 }, () => ({
        role: 'Teacher',
        prompt: 'b'.repeat(500),
        text: 'c'.repeat(1200),
        revised: false,
      })),
    })),
  };
  expect(Buffer.byteLength(JSON.stringify(long))).toBeGreaterThan(2000000);
  await replaceWith(page, long);
  await expect(page.getByText('备份已导入，学习进度已恢复。')).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出学习备份' }).click();
  const file = await (await download).path();
  const back = await readFile(file);
  expect(back.length).toBeGreaterThan(2000000);
  expect(JSON.parse(back.toString('utf8')).knowledge.words.length).toBe(200);
  await replaceWith(page, state);
  expect(JSON.parse((await stored(page))!).profile.minutes).toBe(10);
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByLabel('导入学习备份文件').setInputFiles(file);
  await expect(page.getByRole('button', { name: '30 分钟 沉浸学习' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.reload();
  const saved = JSON.parse((await stored(page))!);
  expect(saved.knowledge.words.at(-1)).toEqual(long.knowledge!.words!.at(-1));
  expect(saved.outputs.length).toBe(100);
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
