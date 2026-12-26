import { maxBookLength, maxPageLength, maxPages, type SourcePage } from './course';

export type ScanLanguage = 'eng' | 'eng+chi_sim';
export type Source = {
  type: 'images' | 'pdf' | 'text';
  title: string;
  count: number;
  identity: () => Promise<string>;
  text: (page: number) => Promise<string>;
  draw: (page: number, canvas: HTMLCanvasElement, signal: AbortSignal) => Promise<void>;
  close: () => void;
};
export type DraftPage = {
  number: number;
  kind: SourcePage['kind'];
  text: string;
  confidence?: number;
  state: 'waiting' | 'check' | 'accepted' | 'excluded';
  error?: string;
  angle?: number;
};

export const readerBase = () => new URL(import.meta.env.BASE_URL + 'reader/', location.origin).href;

// Use the exact file contents in page order. Hash only when a learner
// exports/resumes a draft, in bounded chunks, never retaining the bytes.
function identityFor(files: Blob[]) {
  let key: string;
  const size = 4 * 1024 * 1024;
  async function fingerprint(data: ArrayBuffer) {
    const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return async () => {
    if (key) return key;
    const chunks: string[] = [];
    for (const f of files) {
      chunks.push(String(f.size));
      for (let at = 0; at < f.size; at += size)
        chunks.push(await fingerprint(await f.slice(at, at + size).arrayBuffer()));
    }
    key = await fingerprint(new TextEncoder().encode(chunks.join('/')).buffer);
    return key;
  };
}
function blank(canvas: HTMLCanvasElement, width: number, height: number) {
  if (!(width > 0 && height > 0 && Number.isFinite(width + height))) throw Error();
  const scale = Math.min(3, 2450 / Math.max(width, height), Math.sqrt(4300000 / (width * height)));
  canvas.width = Math.max(1, Math.ceil(width * scale));
  canvas.height = Math.max(1, Math.ceil(height * scale));
  const ctx = canvas.getContext('2d', { alpha: false })!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return scale;
}
export function rotate(canvas: HTMLCanvasElement, angle: number) {
  if (!angle) return;
  const copy = document.createElement('canvas');
  copy.width = canvas.width;
  copy.height = canvas.height;
  copy.getContext('2d')!.drawImage(canvas, 0, 0);
  if (angle % 180 !== 0) {
    canvas.width = copy.height;
    canvas.height = copy.width;
  }
  const ctx = canvas.getContext('2d')!;
  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((angle * Math.PI) / 180);
  ctx.drawImage(copy, -copy.width / 2, -copy.height / 2);
  ctx.restore();
  copy.width = copy.height = 0;
}

export function textSource(title: string, text: string): Source {
  if (!text.trim()) throw Error('文件里没有可读取的文字。');
  if (text.includes('\u0000') || text.includes('\uFFFD'))
    throw Error('文本有乱码，请用 UTF-8 编码导入。');
  if (text.length > maxBookLength) throw Error('书稿超过 300 万字，请按章节分开导入。');
  const parts: string[] = [];
  for (let page of text.replace(/\r\n?/g, '\n').split(/\f|^\s*---\s*$/m)) {
    while (page.length > 3000) {
      let cut = page.lastIndexOf('\n', 3000);
      if (cut < 1200) {
        const ends = Array.from(page.slice(0, 3001).matchAll(/[.!?。！？][”"’')\]]*\s/g));
        const last = ends.at(-1);
        cut = last ? last.index + last[0].length - 1 : -1;
      }
      if (cut < 1200) cut = page.lastIndexOf(' ', 3000);
      if (cut < 1200) cut = 3000;
      parts.push(page.slice(0, cut));
      page = page.slice(cut).trimStart();
    }
    parts.push(page);
  }
  if (parts.length > maxPages) throw Error('分段过多，请按章节导入。');
  return {
    type: 'text',
    title,
    count: parts.length,
    identity: identityFor([new Blob([text])]),
    text: async (n) => parts[n - 1],
    draw: async () => {},
    close: () => {},
  };
}

type TextLayerItem = {
  str: string;
  hasEOL: boolean;
  transform: number[];
  width: number;
  height: number;
};
export function layoutText(items: TextLayerItem[]) {
  let text = '',
    prev: TextLayerItem | undefined;
  for (const item of items) {
    const lineBreak =
      prev && Math.abs(item.transform[5] - prev.transform[5]) > Math.max(3, item.height * 0.6);
    const gap = prev && item.transform[4] - (prev.transform[4] + prev.width);
    if (text && !text.endsWith('\n')) {
      if (lineBreak) text += '\n';
      else if (
        gap &&
        gap > Math.max(1, item.height * 0.15) &&
        !/\s$/.test(text) &&
        !/^\s/.test(item.str)
      )
        text += ' ';
    }
    text += item.str;
    if (item.hasEOL) text += '\n';
    prev = item;
    if (text.length > maxPageLength) throw new RangeError('单页文字过多');
  }
  return text.trim();
}
async function pdfSource(file: File, title: string, signal: AbortSignal): Promise<Source> {
  const pdf = await import('pdfjs-dist');
  const root = readerBase() + 'pdf/';
  pdf.GlobalWorkerOptions.workerSrc = root + 'pdf.worker.min.js';
  const data = new Uint8Array(await file.arrayBuffer());
  signal.throwIfAborted();
  const task = pdf.getDocument({
    data,
    cMapUrl: root + 'cmaps/',
    cMapPacked: true,
    standardFontDataUrl: root + 'standard_fonts/',
    wasmUrl: root + 'wasm/',
    iccUrl: root + 'iccs/',
    enableXfa: false,
    maxImageSize: 60000000,
    canvasMaxAreaInBytes: 32000000,
    verbosity: 0,
  });
  const close = () => {
    void task.destroy().catch(() => {});
  };
  signal.addEventListener('abort', close, { once: true });
  try {
    const doc = await task.promise;
    if (doc.numPages > 100000) throw Error();
    return {
      type: 'pdf',
      title,
      count: doc.numPages,
      identity: identityFor([file]),
      close,
      async text(n) {
        const page = await doc.getPage(n);
        try {
          const content = await page.getTextContent();
          return layoutText(
            content.items.filter(
              (item): item is Extract<typeof item, { str: string }> => 'str' in item,
            ),
          );
        } catch (error) {
          signal.throwIfAborted();
          if (error instanceof RangeError) throw error;
          // A broken embedded layer can still have a readable page image.
          return '';
        } finally {
          page.cleanup();
        }
      },
      async draw(n, canvas, cancel) {
        const page = await doc.getPage(n);
        try {
          cancel.throwIfAborted();
          const size = page.getViewport({ scale: 1 });
          const scale = blank(canvas, size.width, size.height);
          const render = page.render({
            canvas,
            viewport: page.getViewport({ scale }),
            annotationMode: pdf.AnnotationMode.DISABLE,
          });
          const stop = () => render.cancel();
          cancel.addEventListener('abort', stop, { once: true });
          try {
            await render.promise;
          } finally {
            cancel.removeEventListener('abort', stop);
          }
        } finally {
          page.cleanup();
        }
      },
    };
  } catch (e) {
    close();
    if (e instanceof Error && e.name === 'PasswordException')
      throw Error('这份 PDF 需要密码。请使用你有权阅读的未加密版本。');
    throw Error('无法读取这份 PDF。请检查文件，或把书页导出为图片后再试。');
  }
}

export async function openSource(files: File[], signal: AbortSignal): Promise<Source> {
  const first = files[0];
  if (!first || files.some((f) => !f.size)) throw Error('请选择非空文件。');
  if (files.length > maxPages || files.reduce((a, f) => a + f.size, 0) > 250 * 1024 * 1024)
    throw Error('一次最多读取 1,000 张图片或 250 MB，请分章导入。');
  const title =
    first.name
      .replace(/\.[^.]+$/, '')
      .trim()
      .slice(0, 120) || '我的书本';
  if (files.length === 1 && /\.pdf$/i.test(first.name)) return pdfSource(first, title, signal);
  if (files.length === 1 && /\.(txt|md)$/i.test(first.name)) {
    if (first.size > 12000000) throw Error('文本文件太大，请按章节分开导入。');
    return textSource(title, await first.text());
  }
  if (!files.every((f) => /\.(png|jpe?g|webp)$/i.test(f.name)))
    throw Error('请一次选择一份 PDF、TXT、MD，或一组 JPG、PNG、WebP 图片。');
  const ordered = [...files].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { numeric: true }),
  );
  return {
    type: 'images',
    title,
    count: files.length,
    identity: identityFor(ordered),
    text: async () => '',
    close: () => {},
    async draw(n, canvas, cancel) {
      const file = ordered[n - 1];
      const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
      if (
        !(
          (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) ||
          (bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71) ||
          String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP'
        )
      )
        throw Error('图片格式无效');
      const image = await createImageBitmap(file);
      try {
        cancel.throwIfAborted();
        blank(canvas, image.width, image.height);
        canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
      } finally {
        image.close();
      }
    },
  };
}

export function needsScan(text: string) {
  if (/[\u0000-\u0008\uFFFD]/.test(text)) return true;
  // Prefer a short, valid printed entry (e.g. "exit 出口") over OCR.
  // A page number or heading alone can sit above a scanned page.
  return (
    !/[A-Za-z]{2}/.test(text) ||
    /^(?:page|unit|chapter|lesson|section|part)\s*(?:\d+|[ivx]+)?\s*$/i.test(text.trim())
  );
}

export function pageRange(first: number, last: number, count: number) {
  if (
    !Number.isInteger(first) ||
    !Number.isInteger(last) ||
    first < 1 ||
    last < first ||
    last > count ||
    last - first >= maxPages
  )
    return [];
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}

export function readyPages(drafts: DraftPage[]) {
  const included = drafts.filter((p) => p.state !== 'excluded');
  if (
    !included.length ||
    included.some(
      (p) => p.state !== 'accepted' || !p.text.trim() || p.text.length > maxPageLength,
    ) ||
    included.reduce((n, p) => n + p.text.length, 0) > maxBookLength
  )
    return [];
  return included.map(({ number, text, kind, confidence }) => ({ number, text, kind, confidence }));
}
