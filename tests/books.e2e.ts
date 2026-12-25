import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { evidenceDir } from './evidence';
import { chunksOf } from '../src/books/course';
import { STORAGE_KEY } from '../src/learning';

const line = 'The next train leaves at eight fifteen.';
const first = [
  'Unit 1  A train journey',
  line,
  'We should wait on platform three.',
  'I need a few more minutes.',
  'Can you check the time again?',
];
const second =
  'Unit 2 At the library\nMia: What time does the library close?\nBen: It closes at six on Friday.\nWe can meet by the front desk.';
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
const click = async (p: Page, name: string) => button(p, name).click();
const draft = (p: Page) => p.getByLabel('本页校对稿', { exact: true });
const choose = (p: Page) => p.getByLabel('选择书本文件');
const body = (p: Page) => p.locator('.books');
const saved = (p: Page) => expect(body(p).getByText('本机已保存', { exact: true })).toBeVisible();
const shot = async (p: Page, name: string) => {
  await expect
    .poll(() => p.evaluate(() => document.documentElement.scrollWidth - innerWidth))
    .toBeLessThanOrEqual(1);
  const top = await p.evaluate(() => {
    const before = scrollY;
    window.scrollTo({ top: 0, behavior: 'instant' });
    return before;
  });
  await p.screenshot({
    path: evidenceDir + '/books-' + name + '.png',
    animations: 'disabled',
    fullPage: true,
  });
  await p.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), top);
};
async function open(p: Page, newUser = true) {
  await p.goto('./');
  if (newUser) await click(p, '开启我的学习旅程');
  await click(p, '书本课程');
  await expect(p.getByRole('heading', { name: '书本课程', exact: true })).toBeVisible();
  await expect(p.locator('.local-label')).toContainText('书本单独保存');
}
async function pasted(p: Page, text: string, save = false) {
  await click(p, '粘贴文本');
  await p.getByLabel('粘贴书本原文').fill(text);
  await click(p, '分析文本');
  await click(p, '开始读取');
  await click(p, '已核对本页');
  if (save) await p.getByLabel('保存校对稿和进度到本机书架').check();
  await click(p, '用校对稿生成课程');
  if (save) await saved(p);
}

// Synthetic pages are created in memory. One page has no text layer at all.
async function fixture(page: Page) {
  const source = await page.context().newPage();
  await source.setContent(
    '<html><head><style>@page{size:8in 6in;margin:0}body{margin:0}canvas{width:8in;height:6in;display:block}article{padding:46px;font:22px Arial;line-height:1.75;break-before:page}</style></head><body><canvas width="1600" height="1200"></canvas><article>' +
      second.replaceAll('\n', '<br>') +
      '</article></body></html>',
  );
  const data = await source.evaluate((lines) => {
    const c = document.querySelector('canvas')!,
      ctx = c.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#111';
    ctx.font = 'bold 62px Arial';
    ctx.fillText(lines[0], 100, 185);
    ctx.font = '48px Arial';
    lines.slice(1).forEach((s, i) => ctx.fillText(s, 100, 320 + 104 * i));
    return c.toDataURL().split(',')[1];
  }, first);
  const pdf = await source.pdf({ printBackground: true, preferCSSPageSize: true });
  await source.close();
  return { pdf, png: Buffer.from(data, 'base64') };
}
test('read a real mixed PDF, confirm its original pages, use help, save, recover, recheck and remove a local course', async ({
  page,
}) => {
  test.setTimeout(150000);
  const { pdf } = await fixture(page);
  const errors: string[] = [],
    requests: string[] = [],
    unsafe: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await open(page);
  await expect(button(page, '选择书籍或图片')).toBeVisible();
  const host = new URL(page.url()).origin;
  page.context().on('request', (r) => {
    if (!r.url().startsWith('http')) return;
    const url = new URL(r.url());
    requests.push(url.pathname);
    if (
      url.origin !== host ||
      !['GET', 'HEAD'].includes(r.method()) ||
      r.postData() ||
      /private-study-sample|eight.fifteen/i.test(decodeURI(r.url()))
    )
      unsafe.push(url.pathname);
  });
  await choose(page).setInputFiles({
    name: 'private-study-sample.pdf',
    mimeType: 'application/pdf',
    buffer: pdf,
  });
  await expect(body(page)).toContainText('共 2 页');
  await click(page, '开始读取');
  await expect(draft(page)).toHaveValue(/next train leaves/i, { timeout: 90000 });
  await expect(body(page)).toContainText('扫描识别');
  await expect(body(page)).toContainText('OCR 置信度');
  await expect(button(page, '用校对稿生成课程')).toBeDisabled();
  await expect
    .poll(() =>
      page.locator('.page-image canvas').evaluate((el) => {
        const canvas = el as HTMLCanvasElement;
        if (canvas.width < 1000 || canvas.height < 750) return false;
        const pixels = canvas
          .getContext('2d')!
          .getImageData(0, 0, canvas.width, canvas.height).data;
        return pixels.some((channel, i) => i % 4 === 0 && channel < 90 && pixels[i + 3] === 255);
      }),
    )
    .toBe(true);
  await shot(page, 'proof');
  await draft(page).fill(first.join('\n').replace('I need', '| need'));
  await body(page)
    .getByRole('button', { name: /第 4 行.*\|/ })
    .click();
  expect(
    await draft(page).evaluate(
      (e) => (e as HTMLTextAreaElement).selectionEnd! - (e as HTMLTextAreaElement).selectionStart!,
    ),
  ).toBe(1);
  await draft(page).fill(first.join('\n'));
  await click(page, '已核对本页');
  await expect(draft(page)).toHaveValue(/It closes at six on Friday/);
  await expect(body(page)).toContainText('PDF 文字层');
  await expect(button(page, '用校对稿生成课程')).toBeDisabled();
  await click(page, '已核对本页');
  await expect(body(page)).toContainText('可练 7 处');
  await expect(page.getByLabel('保存校对稿和进度到本机书架')).not.toBeChecked();
  await page.getByLabel('保存校对稿和进度到本机书架').check();
  await click(page, '用校对稿生成课程');
  await saved(page);
  await click(page, '开始第一句');
  await expect(body(page).locator('blockquote mark')).toHaveText(line);
  await expect(body(page).locator('.reading-cues')).toContainText('at eight fifteen');
  await click(page, 'train');
  await shot(page, 'observe');
  await click(page, '读懂了，合上原文');
  await expect(body(page).locator('.book-line')).not.toContainText('train');
  await expect(page.getByRole('group', { name: '书中词语选项' })).toHaveCount(0);
  await click(page, '看首字母');
  await click(page, '辨析书中词');
  const options = page.getByRole('group', { name: '书中词语选项' }).getByRole('button');
  await expect(options).toHaveCount(3);
  for (const o of await options.allTextContents()) expect(first.join(' ') + second).toContain(o);
  await click(page, 'train');
  await click(page, '核对原词');
  await click(page, '继续还原整句');
  await page.getByLabel('默写书中原句').fill('The next train leaves at eight fifty.');
  await click(page, '核对原句');
  await expect(body(page)).toContainText('第 7 个词');
  await click(page, '借用原文句框');
  await expect(body(page).locator('.reading-cues')).toContainText('The ___ train');
  await click(page, '用原句片段拼一拼');
  const chunks = chunksOf(line);
  await click(page, chunks[0]);
  await click(page, '撤回一段');
  for (const part of chunks) await click(page, part);
  await shot(page, 'rebuild');
  await click(page, '核对原句');
  await click(page, '继续转述');
  await page.getByLabel('我的转述').fill('Private draft: it will not leave at 8:50.');
  await click(page, '说好了，对照原文');
  await expect(body(page)).toContainText('否定标记有变化');
  await expect(body(page)).toContainText('数字写法');
  await click(page, '意思一致，记录自评');
  await expect(body(page)).toContainText('借助后还原 · 已转述自评');
  await saved(page);
  await click(page, '查看课程进度');
  await expect(body(page)).toContainText('已练 1 / 7');
  await shot(page, 'directory');
  const download = page.waitForEvent('download');
  await click(page, '导出书本备份');
  const data = readFileSync(await (await download).path());
  const { course } = JSON.parse(data.toString());
  expect(course.pages[0].text).toBe(first.join('\n'));
  const evidence = course.records[course.current];
  expect(evidence.next - evidence.completed).toBe(600000);
  expect(data.toString()).not.toMatch(/Private draft|data:image|%PDF/);
  const state = await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY);
  expect(state).not.toContain('private-study-sample');
  await open(page, false);
  await page.locator('.shelf-open').click();
  await expect(body(page)).toContainText('已练 1 / 7');
  await click(page, '查看本页校对稿');
  await click(page, '重新校对本页');
  await page
    .getByLabel('修改本页校对稿')
    .fill(first.join('\n').replace('eight fifteen', 'eight twenty'));
  await click(page, '已重新核对，更新本页');
  await saved(page);
  await expect(body(page)).toContainText('已练 0 / 7');
  await click(page, '我的书架');
  await click(page, '移除 private-study-sample');
  await click(page, '保留');
  await click(page, '移除 private-study-sample');
  await click(page, '确认删除本机课程');
  await page
    .getByLabel('选择书本备份')
    .setInputFiles({ name: 'sample.json', mimeType: 'application/json', buffer: data });
  await expect(body(page)).toContainText('已练 1 / 7');
  await expect(body(page)).toContainText('仅本页学习');
  expect(requests.some((s) => s.endsWith('/reader/pdf/pdf.worker.min.js'))).toBe(true);
  expect(requests.some((s) => s.endsWith('/reader/ocr/worker.min.js'))).toBe(true);
  expect(unsafe).toEqual([]);
  expect(errors).toEqual([]);
});

test('tablet upload supports both language packs, stop and resume, rotation and user-confirmed replacement', async ({
  page,
}) => {
  test.setTimeout(150000);
  const { png } = await fixture(page);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.setViewportSize({ width: 820, height: 1090 });
  await open(page);
  await choose(page).setInputFiles({ name: 'test-image.png', mimeType: 'image/png', buffer: png });
  await page.getByLabel('扫描识别语言').selectOption('eng+chi_sim');
  await click(page, '开始读取');
  await click(page, '停止读取');
  await expect(body(page)).toContainText('已暂停');
  await click(page, '继续读取剩余 1 页');
  await expect(draft(page)).toHaveValue(/train/i, { timeout: 90000 });
  await expect(body(page)).toContainText('OCR 置信度');
  await click(page, '旋转原页');
  const canvas = page.locator('.page-image canvas');
  await expect
    .poll(() =>
      canvas.evaluate((e) => (e as HTMLCanvasElement).height > (e as HTMLCanvasElement).width),
    )
    .toBe(true);
  await click(page, '重新识别本页');
  await expect(button(page, '确认替换本页校对稿')).toBeVisible();
  await click(page, '取消替换');
  await expect(draft(page)).toHaveValue(/train/i);
  await shot(page, 'tablet');
  expect(errors).toEqual([]);
});

test('phone dialogue rehearses a reply and records a one-day independent review, guarding unsaved text', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await open(page);
  await shot(page, 'mobile-start');
  await click(page, '用两页示例试学');
  await page.getByLabel('结束页').fill('1');
  await click(page, '开始读取');
  await click(page, '已核对本页');
  await draft(page).fill((await draft(page).inputValue()) + '\n');
  await expect(button(page, '用校对稿生成课程')).toBeDisabled();
  await click(page, '已核对本页');
  await click(page, '用校对稿生成课程');
  await body(page).locator('.study-row').nth(1).click();
  await click(page, 'leaves');
  await shot(page, 'mobile-dialogue');
  await click(page, '读懂了，合上原文');
  await page.getByLabel('书中缺少的词').fill('leaves');
  await click(page, '核对原词');
  await click(page, '继续还原整句');
  await expect(body(page)).toContainText('Mia: When does the next train leave?');
  await expect(body(page)).not.toContainText('eight fifteen');
  await page.getByLabel('默写书中原句').fill('It leaves at eight fifteen.');
  await click(page, '核对原句');
  await click(page, '继续转述');
  await shot(page, 'mobile-retell');
  await click(page, '先记录原文练习，跳过转述');
  await expect(body(page)).toContainText('独立还原');
  const download = page.waitForEvent('download');
  await click(page, '导出书本备份');
  const { course } = JSON.parse(readFileSync(await (await download).path(), 'utf-8'));
  const evidence = course.records[course.current];
  expect(evidence.next - evidence.completed).toBe(86400000);
  page.once('dialog', (d) => d.dismiss());
  await click(page, '知识与词库');
  await expect(body(page)).toContainText('独立还原');
  page.once('dialog', (d) => d.accept());
  await click(page, '我的书架');
  await expect(button(page, '选择书籍或图片')).toBeVisible();
  await expect(page.locator('.shelf-open')).toHaveCount(0);
});
test('unreadable files, invalid backups, skipped pages and two-tab conflicts preserve saved work', async ({
  page,
}) => {
  await open(page);
  const bad = Buffer.from('not a book');
  await choose(page).setInputFiles({
    name: 'empty.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.alloc(0),
  });
  await expect(body(page)).toContainText('非空文件');
  await choose(page).setInputFiles({
    name: 'broken.pdf',
    mimeType: 'application/pdf',
    buffer: bad,
  });
  await expect(body(page)).toContainText('无法读取这份 PDF', { timeout: 15000 });
  await page
    .getByLabel('选择书本备份')
    .setInputFiles({ name: 'empty.json', mimeType: 'application/json', buffer: bad });
  await expect(body(page)).toContainText('无法导入书本备份');
  await click(page, '用两页示例试学');
  await click(page, '开始读取');
  await click(page, '跳过本页');
  await click(page, '已核对本页');
  await expect(body(page)).toContainText('跳过 1 页');
  await page.getByLabel('保存校对稿和进度到本机书架').check();
  await click(page, '用校对稿生成课程');
  await saved(page);
  await expect(body(page)).toContainText('已练 0 / 2');
  const other = await page.context().newPage();
  await open(other, false);
  await other.locator('.shelf-open').click();
  await click(other, '开始第一句');
  await click(page, '开始第一句');
  await click(page, 'train');
  await saved(page);
  await click(other, 'late');
  await expect(body(other)).toContainText('另一个页面已更新');
  await expect(button(other, '导出书本备份')).toBeEnabled();
  await other.close();
  await open(page, false);
  await page.locator('.shelf-open').click();
  await click(page, '开始第一句');
  await expect(button(page, 'train')).toHaveAttribute('aria-pressed', 'true');
});
test('a temporary plain-text course does not load PDF or OCR or submit its source', async ({
  page,
}) => {
  const unwanted: string[] = [];
  page.context().on('request', (r) => {
    if (r.url().includes('/reader/') || r.method() !== 'GET' || r.url().includes('secluded'))
      unwanted.push(r.url());
  });
  await open(page);
  await pasted(page, 'Unit 4\nA secluded place.\n请仔细阅读这句话。');
  await click(page, '开始第一句');
  await expect(body(page).locator('blockquote mark')).toHaveText('A secluded place.');
  await expect(body(page).locator('blockquote')).toContainText('请仔细阅读这句话。');
  expect(unwanted).toEqual([]);
});

test('looks up exact word uses within the checked book and hides references before recall', async ({
  page,
}) => {
  await open(page);
  await pasted(
    page,
    'Unit 1\nWe meet at the station.\nThe train stops at the station.\nstation 车站\nstationery 文具',
  );
  await click(page, '开始第一句');
  await click(page, 'station');
  await click(page, '在本书中找用法 · station');
  const excerpts = body(page).locator('.book-references');
  await expect(excerpts).toContainText('station 车站');
  await expect(excerpts).toContainText('The train stops at the station.');
  await expect(excerpts).not.toContainText('stationery');
  await shot(page, 'references');
  await click(page, '读懂了，合上原文');
  await expect(excerpts).toHaveCount(0);
  await expect(page.locator('.practice-sheet')).not.toContainText('station');
});

test('directory search keeps the icon clear of the placeholder and typed query across widths', async ({
  page,
}) => {
  await open(page);
  await click(page, '用两页示例试学');
  await click(page, '开始读取');
  await click(page, '已核对本页');
  await click(page, '已核对本页');
  await click(page, '用校对稿生成课程');
  const search = page.getByLabel('搜索全书原句');
  const icon = body(page).locator('.book-search svg');
  const clearance = async () => {
    const bounds = await icon.boundingBox();
    if (!bounds) throw Error('Missing search icon');
    const start = await search.evaluate((input) => {
      const style = getComputedStyle(input);
      return input.getBoundingClientRect().left + input.clientLeft + parseFloat(style.paddingLeft);
    });
    return start - (bounds.x + bounds.width);
  };
  for (const width of [320, 360, 820, 1360]) {
    await page.setViewportSize({ width, height: 850 });
    await expect(search).toHaveValue('');
    expect(await clearance(), 'empty field at ' + width).toBeGreaterThanOrEqual(6);
    await search.fill('ticket');
    await expect(body(page).locator('.study-row')).toHaveText([/ticket office/]);
    expect(await clearance(), 'typed query at ' + width).toBeGreaterThanOrEqual(6);
    await click(page, '清除搜索');
  }
});

test('resume partially checked work only for identical input, search quotes, and choose a chapter', async ({
  page,
}) => {
  await open(page);
  await click(page, '用两页示例试学');
  await click(page, '开始读取');
  await draft(page).fill((await draft(page).inputValue()).replace('eight fifteen', 'eight thirty'));
  await click(page, '已核对本页');
  const dl = page.waitForEvent('download');
  await click(page, '导出校对进度');
  const buffer = readFileSync(await (await dl).path());
  const copy = { name: 'proof.json', mimeType: 'application/json', buffer };
  expect(JSON.parse(buffer.toString()).pages[0].state).toBe('accepted');
  page.once('dialog', (d) => d.accept());
  await click(page, '更换资料');
  await click(page, '粘贴文本');
  await page.getByLabel('粘贴书本原文').fill('Another book.');
  await click(page, '分析文本');
  await page.getByLabel('选择校对进度备份').setInputFiles(copy);
  await expect(body(page)).toContainText('不属于当前原书');
  await click(page, '更换资料');
  await click(page, '用两页示例试学');
  await page.getByLabel('选择校对进度备份').setInputFiles(copy);
  await expect(body(page)).toContainText('已校对 1 / 2');
  await expect(draft(page)).toHaveValue(/Unit 2/);
  await expect(button(page, '用校对稿生成课程')).toBeDisabled();
  await click(page, '已核对本页');
  await click(page, '用校对稿生成课程');
  await page.getByLabel('搜索全书原句').fill('Eight THIRTY');
  await expect(body(page)).toContainText('可练原句中找到 1 处');
  await body(page).locator('.study-row').click();
  await expect(body(page).locator('blockquote mark')).toHaveText('It leaves at eight thirty.');
  await click(page, '返回课程目录');
  await page.getByLabel('从章节开始练习').selectOption({ index: 2 });
  await expect(body(page).locator('blockquote mark')).toHaveText('The train is running late.');
});

test('book reminder links back to due quotes, and saved assistance survives an interruption', async ({
  page,
}) => {
  await page.clock.install();
  await open(page);
  await pasted(page, 'Unit 3\nA quiet library.', true);
  await click(page, '开始第一句');
  await click(page, '读懂了，合上原文');
  await click(page, '看首字母');
  await saved(page);
  await page.reload();
  await click(page, '书本课程');
  await page.locator('.shelf-open').click();
  await click(page, '开始第一句');
  await click(page, '读懂了，合上原文');
  await expect(body(page)).toContainText('已使用帮助或重试');
  await page.getByLabel('书中缺少的词').fill('library');
  await click(page, '核对原词');
  await click(page, '继续还原整句');
  await page.getByLabel('默写书中原句').fill('A quiet library.');
  await click(page, '核对原句');
  await click(page, '继续转述');
  await click(page, '先记录原文练习，跳过转述');
  await saved(page);
  await page.getByRole('button', { name: /^温故知新/ }).click();
  await expect(page.locator('.book-reminder')).toContainText('暂时没有');
  await page.clock.fastForward(630000);
  await expect(page.locator('.book-reminder')).toContainText('1 处原文到期');
  await expect(page.locator('.book-reminder')).not.toContainText('A quiet library.');
  await click(page, '前往本机书架');
  await page.locator('.shelf-open').click();
  await click(page, '复习到期原句');
  await expect(body(page).locator('blockquote mark')).toHaveText('A quiet library.');
});

test('a learner can move from keyword to sentence opening before retelling, and compare written times', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await pasted(page, 'The train leaves at eight fifteen.');
  await click(page, '开始第一句');
  await click(page, 'train');
  await click(page, '读懂了，合上原文');
  await page.getByLabel('书中缺少的词').fill('train');
  await click(page, '核对原词');
  await click(page, '继续还原整句');
  await page.getByLabel('默写书中原句').fill('The train leaves at eight fifteen.');
  await click(page, '核对原句');
  await click(page, '继续转述');
  const card = page.locator('.practice-sheet');
  await expect(card).not.toContainText('eight fifteen');
  await click(page, '提示一个关键词');
  await expect(card.locator('.reading-cues')).toContainText('train');
  await click(page, '借用原句开头');
  await expect(card.locator('.reading-cues')).toContainText('The train…');
  await expect(card).not.toContainText('eight fifteen');
  await page.getByLabel('我的转述').fill('The train departs at eight fifty.');
  await shot(page, 'retell-hints');
  await click(page, '说好了，对照原文');
  await expect(card).toContainText('数字写法');
  await page.getByLabel('我的转述').fill('It departs at eight fifteen.');
  await click(page, '说好了，对照原文');
  await expect(card).not.toContainText('数字写法');
  await click(page, '意思一致，记录自评');
  await expect(card).toContainText('借助后还原 · 已转述自评');
});

test('a paused multi-page scan can become a course without silently dropping pending pages', async ({
  page,
}) => {
  await open(page);
  await click(page, '用两页示例试学');
  const json = {
    type: 'little-by-little-proof',
    version: 1,
    source: '',
    title: 'Partial',
    index: 0,
    pages: [
      { number: 1, text: 'Morning trains.', kind: 'manual', state: 'check' },
      { number: 2, text: '', kind: 'manual', state: 'waiting' },
    ],
    language: 'eng',
    force: false,
  };
  await click(page, '开始读取');
  const dl = page.waitForEvent('download');
  await click(page, '导出校对进度');
  const data = JSON.parse(readFileSync(await (await dl).path(), 'utf-8'));
  json.source = data.source;
  page.once('dialog', (d) => d.accept());
  await click(page, '更换资料');
  await click(page, '用两页示例试学');
  await page.getByLabel('选择校对进度备份').setInputFiles({
    name: 'partial.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(json)),
  });
  await expect(button(page, '用校对稿生成课程')).toBeDisabled();
  page.once('dialog', (d) => d.dismiss());
  await click(page, '只学习已读取的部分');
  await expect(button(page, '继续读取剩余 1 页')).toBeEnabled();
  page.once('dialog', (d) => d.accept());
  await click(page, '只学习已读取的部分');
  await click(page, '已核对本页');
  await expect(body(page)).toContainText('跳过 1 页');
  await click(page, '下一页');
  await click(page, '恢复本页');
  await expect(button(page, '用校对稿生成课程')).toBeDisabled();
  await click(page, '继续读取剩余 1 页');
  await expect(draft(page)).toHaveValue(/Unit 2/);
  await click(page, '已核对本页');
  await click(page, '用校对稿生成课程');
  await expect(body(page)).toContainText('已练 0 / 3');
});

test('proofreading flags a possible omitted sentence, then offers word-list cues and contrasts without showing the initial', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await open(page);
  const raw = [
    'Unit 1 · My journey',
    'Vocabulary',
    'platform /ˈplætfɔːm/ n. 站 台',
    'train n. 火车',
    'bus n. 公共汽车',
    'ferry n. 渡轮',
    'Page 12',
    'The train leaves at five.',
    'The bus leaves at eleven.',
    'The ferry leaves at six.',
    '| live next to the U.S. office.',
  ].join('\n');
  await click(page, '粘贴文本');
  await page.getByLabel('粘贴书本原文').fill(raw);
  await click(page, '分析文本');
  await click(page, '开始读取');
  await click(page, '已核对本页');
  await expect(body(page)).toContainText('1 页仍有疑似误读');
  await expect(body(page)).toContainText('可练 7 处');
  await click(page, '复查第 1 页');
  await draft(page).fill(raw.replace('| live', 'I live'));
  await expect(button(page, '用校对稿生成课程')).toBeDisabled();
  await click(page, '已核对本页');
  await expect(body(page)).not.toContainText('仍有疑似误读');
  await expect(body(page)).toContainText('可练 8 处');
  await click(page, '用校对稿生成课程');
  await expect(page.locator('.study-row')).toHaveCount(8);
  await expect(page.locator('.study-row').first()).not.toContainText('ˈplæt');
  await expect(page.locator('.study-row').last()).toContainText('I live next to the U.S. office.');
  await click(page, '开始第一句');
  await expect(body(page).locator('blockquote mark')).toHaveText('platform');
  await click(page, '读懂了，合上原文');
  const sheet = page.locator('.practice-sheet');
  await expect(sheet).toContainText('同一行的原文 · 站 台');
  await expect(sheet).toContainText('刚才读到的是哪个词');
  await expect(page.locator('.book-steps')).not.toContainText('还原句子');
  await expect(sheet).not.toContainText('platform');
  await shot(page, 'list-cue');
  await page.getByLabel('书中缺少的词').fill('platform');
  await click(page, '核对原词');
  await click(page, '继续转述');
  await expect(sheet).not.toContainText(/站\s*台/);
  await click(page, '说好了，对照原文');
  await expect(sheet).toContainText('同一行的原文 · 站 台');
  await click(page, '返回课程目录');
  await page.locator('.study-row').filter({ hasText: 'The train leaves at five.' }).click();
  await click(page, 'train');
  await click(page, '读懂了，合上原文');
  await expect(sheet).not.toContainText('train');
  await click(page, '辨析书中词');
  await expect(sheet).not.toContainText('t…');
  const choices = page.getByRole('group', { name: '书中词语选项' }).getByRole('button');
  expect((await choices.allTextContents()).sort()).toEqual(['bus', 'ferry', 'train']);
  await shot(page, 'word-choices');
  await click(page, 'bus');
  await click(page, '核对原词');
  await expect(sheet).toContainText('另一句里');
  await click(page, 'train');
  await click(page, '核对原词');
  await page.getByText('比较另外的词在书里怎样用').click();
  await expect(sheet).toContainText('The ferry leaves at six.');
  await expect(sheet).toContainText('已使用帮助或重试');
});

test('phone compares a changed time with a verified time, keeps an explicit choice, and omits an unrelated hint', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await open(page);
  const firstTime = 'It will not leave at eight fifteen.';
  const update = 'It will leave at eight fifty instead.';
  await pasted(
    page,
    [
      'Unit 3 A new announcement',
      firstTime,
      update,
      'Please wait on platform four.',
      'An overpass is nearby.',
    ].join('\n'),
    true,
  );
  const entry = page.locator('.study-row').filter({ hasText: update });
  await entry.click();
  const words = page.getByRole('group', { name: '选择回想词' });
  await expect(words.getByRole('button', { name: 'fifty', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(body(page).locator('.reading-cues')).toContainText('at eight fifty');
  await click(page, '读懂了，合上原文');
  const sheet = page.locator('.practice-sheet');
  await expect(sheet).not.toContainText(/fifty|fifteen/);
  await click(page, '辨析书中词');
  const choices = page.getByRole('group', { name: '书中词语选项' }).getByRole('button');
  expect((await choices.allTextContents()).sort()).toEqual(['fifteen', 'fifty']);
  await shot(page, 'time-choices');
  await click(page, 'fifteen');
  await click(page, '核对原词');
  await expect(sheet).toContainText('另一句里');
  await click(page, 'fifty');
  await click(page, '核对原词');
  await page.getByText('比较另外的词在书里怎样用').click();
  await expect(sheet).toContainText(firstTime);
  await expect(sheet).toContainText(update);
  await shot(page, 'time-context');
  await click(page, '返回课程目录');
  await entry.click();
  await click(page, 'instead');
  await saved(page);
  await page.reload();
  await click(page, '书本课程');
  await page.locator('.shelf-open').click();
  await entry.click();
  await expect(words.getByRole('button', { name: 'instead' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await click(page, '读懂了，合上原文');
  await expect(sheet).toContainText('已使用帮助或重试');
  await click(page, '返回课程目录');
  await page.locator('.study-row').filter({ hasText: 'overpass' }).click();
  await click(page, 'nearby');
  await click(page, '读懂了，合上原文');
  await expect(button(page, '辨析书中词')).toHaveCount(0);
  await click(page, '看首字母');
  await expect(sheet).toContainText('n…');
});

test('an imported first-edition book keeps its original offsets and records; fresh books use the new segmentation', async ({
  page,
}) => {
  const text = 'This is the U.S. office.\nI live near the station.';
  const key = '1-' + text.indexOf('office.');
  const course = {
    id: 'original-edition',
    title: 'Original intervals',
    updated: 1000,
    current: key,
    version: 1,
    pages: [{ number: 1, text, kind: 'text' }],
    records: {
      [key]: { focus: 0, completed: 10, interval: 1, next: 86400010, result: 'original' },
    },
  };
  await open(page);
  await page.getByLabel('选择书本备份').setInputFiles({
    name: 'original.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ type: 'little-by-little-book', course })),
  });
  await expect(body(page)).toContainText('已练 1 / 3');
  await click(page, '保存到本机书架');
  await saved(page);
  await page.reload();
  await click(page, '书本课程');
  await page.locator('.shelf-open').click();
  await click(page, '复习到期原句');
  await expect(page.locator('blockquote mark')).toHaveText('office.');
  const dl = page.waitForEvent('download');
  await click(page, '导出书本备份');
  const data = JSON.parse(readFileSync(await (await dl).path(), 'utf8'));
  expect(data.course.version).toBe(1);
  expect(data.course.records).toEqual(course.records);
  await click(page, '我的书架');
  await click(page, '导入新书');
  await pasted(page, text);
  await expect(page.locator('.study-row')).toHaveCount(2);
  await expect(page.locator('.study-row').first()).toContainText('This is the U.S. office.');
  const fresh = page.waitForEvent('download');
  await click(page, '导出书本备份');
  expect(JSON.parse(readFileSync(await (await fresh).path(), 'utf8')).course.version).toBe(3);
});
