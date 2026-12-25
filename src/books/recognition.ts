import type { Worker } from 'tesseract.js';
import { maxPageLength } from './course';
import {
  needsScan,
  readerBase,
  rotate,
  type Source,
  type DraftPage,
  type ScanLanguage,
} from './source';

type Notify = (text: string) => void;
function interruptible<T>(work: Promise<T>, signal: AbortSignal, ms: number) {
  signal.throwIfAborted();
  return new Promise<T>((resolve, reject) => {
    function cleanup() {
      clearTimeout(timer);
      signal.removeEventListener('abort', stop);
    }
    function stop() {
      cleanup();
      reject(new Error('已中断'));
    }
    const timer = setTimeout(stop, ms);
    signal.addEventListener('abort', stop, { once: true });
    work.then(resolve, reject).finally(cleanup);
  });
}
async function start(language: ScanLanguage, signal: AbortSignal, notify: Notify) {
  const { createWorker, OEM } = await import('tesseract.js');
  signal.throwIfAborted();
  const root = readerBase() + 'ocr';
  // Reject initialisation failures as well as recognition failures. No book
  // bytes, names or data URLs are passed to a network API.
  const ready = new Promise<Worker>((resolve, reject) => {
    createWorker(language, OEM.LSTM_ONLY, {
      workerPath: root + '/worker.min.js',
      workerBlobURL: false,
      corePath: root,
      langPath: root,
      cacheMethod: 'none',
      legacyCore: language !== 'eng',
      errorHandler: () => reject(new Error('本机识别组件加载失败')),
      logger: ({ status, progress }) => {
        if (signal.aborted) return;
        if (status === 'recognizing text') notify('识别文字 · ' + Math.round(progress * 100) + '%');
        else if (status === 'loading language traineddata') notify('加载本地识别语言包');
      },
    }).then(resolve, reject);
  });
  try {
    return await interruptible(ready, signal, 120000);
  } catch {
    void ready.then((w) => w.terminate()).catch(() => {});
    throw Error('无法启动本机识别。请检查站点资源后重试，或对照原页手动输入。');
  }
}

export async function readPages({
  source,
  pages,
  language,
  force,
  signal,
  progress,
  receive,
}: {
  source: Source;
  pages: DraftPage[];
  language: ScanLanguage;
  force: boolean;
  signal: AbortSignal;
  progress: (n: number, status: string) => void;
  receive: (draft: DraftPage) => void;
}) {
  let worker: Worker | undefined;
  let current = 0;
  const canvas = document.createElement('canvas');
  try {
    for (const draft of pages) {
      signal.throwIfAborted();
      const number = (current = draft.number);
      let text = '',
        confidence: number | undefined;
      let kind: DraftPage['kind'] = source.type === 'text' ? 'text' : 'pdf';
      try {
        progress(number, '读取第 ' + number + ' 页');
        if (!force || source.type === 'text') text = await source.text(number);
        const original = text;
        if (source.type !== 'text' && (force || needsScan(text))) {
          progress(number, '准备扫描页');
          await source.draw(number, canvas, signal);
          rotate(canvas, draft.angle || 0);
          signal.throwIfAborted();
          if (!worker) {
            progress(number, '启动本机 OCR');
            worker = await start(language, signal, (status) => progress(current, status));
          }
          progress(number, '识别中');
          const result = await interruptible(worker.recognize(canvas), signal, 120000);
          if (result.data.text.trim()) {
            text = result.data.text.trim();
            confidence = Math.min(100, Math.max(0, Math.round(result.data.confidence) || 0));
            kind = 'scan';
          } else if (force || !original.trim()) throw Error();
        }
        if (!text.trim() || text.length > maxPageLength) throw Error();
        if (!signal.aborted)
          receive({ number, text, confidence, kind, state: 'check', angle: draft.angle });
      } catch (e) {
        if (signal.aborted) return;
        const failedStart = e instanceof Error && e.message.startsWith('无法启动本机识别');
        receive({
          ...draft,
          text: draft.text || (text.length <= maxPageLength ? text : ''),
          state: 'check',
          kind: draft.text ? draft.kind : 'manual',
          error: failedStart
            ? e.message
            : e instanceof RangeError || text.length > maxPageLength
              ? '单页文字过多，请分段导入。'
              : '未读到可靠文字，请核对原页、旋转重试，或手动补录。',
        });
        if (failedStart) return;
        if (worker) {
          await worker.terminate();
          worker = undefined;
        }
      } finally {
        canvas.width = canvas.height = 0;
      }
    }
  } finally {
    await worker?.terminate();
  }
}
