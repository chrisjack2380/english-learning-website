import { expect, test, type Page } from '@playwright/test';
import { MODEL_PREFS_KEY } from '../src/model-config';

const first = 'https://first.example.org/v1/chat/completions';
const second = 'https://second.example.org/v1/chat/completions';
const model = 'mock-english-tutor';

async function configure(page: Page, endpoint: string, mockKey: string, edit = false) {
  await page.getByRole('button', { name: '学习设置', exact: true }).click();
  if (edit) {
    await page.getByRole('button', { name: '重新配置', exact: true }).click();
    await expect(page.getByLabel('模型名称')).toHaveValue(model);
  } else {
    await page.getByLabel('模型类型').selectOption('compatible');
    await page.getByLabel('模型名称').fill(model);
  }
  await page.getByLabel('模型请求地址').fill(endpoint);
  await page.getByLabel('个人 API Key', { exact: true }).fill(mockKey);
  await page.getByLabel(/我信任以上模型地址/).check();
  await page.getByRole('button', { name: '测试连接', exact: true }).click();
  await expect(page.getByText('连接测试通过，可以保存。')).toBeVisible();
  await page.getByRole('button', { name: '保存模型配置' }).click();
  await expect(page.getByLabel('个人 API Key', { exact: true })).toHaveValue('');
  await expect(page.locator('.model-row')).toHaveCount(1);
  return page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!).defaultId as string,
    MODEL_PREFS_KEY,
  );
}

async function analyze(page: Page, text: string) {
  await page.getByLabel('想改进的英文表达').fill(text);
  await page.getByRole('button', { name: '用我的 AI 深入分析' }).click();
}

test('an edited endpoint in a second tab cannot reuse the original tab’s authorization', async ({
  page,
  context,
  baseURL,
}) => {
  const initialKey = 'first-tab-test-only';
  const replacementKey = 'second-tab-test-only';
  const calls: { endpoint: string; authorized: boolean }[] = [];
  // Intercept both tabs before opening the settings form. Unexpected POSTs
  // must fail locally too, even if the provider or URL changes by mistake.
  const site = new URL(baseURL!).origin;
  await context.route(
    (url) => url.origin !== site,
    async (route) => {
      const request = route.request();
      const endpoint = request.url();
      const expected =
        endpoint === first ? initialKey : endpoint === second ? replacementKey : null;
      if (expected && request.method() === 'OPTIONS')
        return route.fulfill({
          status: 204,
          headers: {
            'Access-Control-Allow-Origin': site,
            'Access-Control-Allow-Methods': 'POST',
            'Access-Control-Allow-Headers': 'authorization,content-type',
          },
        });
      if (request.method() !== 'POST') return route.abort();
      calls.push({
        endpoint,
        authorized: expected !== null && request.headers().authorization === `Bearer ${expected}`,
      });
      if (!expected) return route.abort();
      const content = request.postDataJSON().messages[0].content.includes('Analyze the sentence')
        ? JSON.stringify({
            analysis: '模拟分析已完成。',
            grammar: '语法正确。',
            corrected: 'We need more time.',
            natural: 'We could use more time.',
            advanced: 'Could we allow a little more time?',
            context: '会议沟通。',
            why: '表达需要时间。',
          })
        : 'OK';
      await route.fulfill({ json: { choices: [{ message: { content } }] } });
    },
  );

  await page.goto('./');
  await page.getByRole('button', { name: '开启我的学习旅程' }).click();
  const id = await configure(page, first, initialKey);
  expect(id).toBeTruthy();
  await page.getByRole('button', { name: '场景探索', exact: true }).click();
  await analyze(page, 'We need more time.');
  await expect(page.getByText('模拟分析已完成。', { exact: true })).toBeVisible();

  const editor = await context.newPage();
  await editor.goto('./');
  expect(await configure(editor, second, replacementKey, true)).toBe(id);
  const before = [
    { endpoint: first, authorized: true },
    { endpoint: first, authorized: true },
    { endpoint: second, authorized: true },
  ];
  expect(calls).toEqual(before);
  // Do not reload the first tab; its original in-memory key must still be
  // present until the app notices the edited destination.
  await analyze(page, 'We need another minute.');
  await expect(
    page.getByText('请先在学习设置中配置或解锁默认模型。', { exact: true }),
  ).toBeVisible();
  expect(calls).toEqual(before);

  await editor.getByRole('button', { name: '场景探索', exact: true }).click();
  await analyze(editor, 'We need more time.');
  await expect(editor.getByText('模拟分析已完成。', { exact: true })).toBeVisible();
  expect(calls).toEqual([...before, { endpoint: second, authorized: true }]);
});
