import {
  currentEdition,
  maxBookLength,
  maxPageLength,
  maxPages,
  studyItems,
  subjectWords,
  quote,
  type Course,
  type Evidence,
  type SourcePage,
} from './course';

export type BookRecord = Omit<Course, 'pages'> & { size: number; total: number };
const invalid = () => new Error('课程文件格式或进度无效，请选择本站导出的书本课程备份。');
const stamp = (n: unknown) =>
  typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n <= 8.64e15;
export function checkedPage(p: SourcePage): SourcePage {
  if (
    !p ||
    !Number.isSafeInteger(p.number) ||
    p.number < 1 ||
    p.number > 100000 ||
    typeof p.text !== 'string' ||
    !p.text.trim() ||
    p.text.length > maxPageLength ||
    !['text', 'scan', 'pdf', 'manual'].includes(p.kind) ||
    (p.confidence !== undefined &&
      (!Number.isFinite(p.confidence) || p.confidence < 0 || p.confidence > 100))
  )
    throw invalid();
  return {
    number: p.number,
    text: p.text,
    kind: p.kind,
    ...(p.confidence !== undefined ? { confidence: p.confidence } : {}),
  };
}

export function parseCourse(data: unknown): Course {
  const c = data as Course;
  if (
    !c ||
    (c.version !== 1 && c.version !== 2 && c.version !== currentEdition) ||
    typeof c.id !== 'string' ||
    !/^[a-z0-9-]{8,80}$/.test(c.id) ||
    typeof c.title !== 'string' ||
    !c.title.trim() ||
    c.title.length > 120 ||
    !stamp(c.updated) ||
    !Array.isArray(c.pages) ||
    !c.pages.length ||
    c.pages.length > maxPages ||
    !c.records ||
    typeof c.records !== 'object' ||
    Array.isArray(c.records)
  )
    throw invalid();
  const pages = c.pages.map(checkedPage);
  if (
    new Set(pages.map((p) => p.number)).size !== pages.length ||
    pages.reduce((n, p) => n + p.text.length, 0) > maxBookLength
  )
    throw invalid();
  const pageMap = new Map(pages.map((p) => [p.number, p.text]));
  const items = new Map(studyItems(pages, c.version).map((s) => [s.id, s]));
  if (!items.has(c.current)) throw invalid();
  const records: Record<string, Evidence> = {};
  for (const [key, v] of Object.entries(c.records)) {
    const item = items.get(key);
    if (
      !item ||
      !v ||
      !Number.isInteger(v.focus) ||
      v.focus < 0 ||
      v.focus >= subjectWords(quote(pageMap.get(item.page)!, item.line)).length ||
      (v.pending !== undefined && typeof v.pending !== 'boolean') ||
      (v.retold !== undefined && typeof v.retold !== 'boolean')
    )
      throw invalid();
    const entry: Evidence = {
      focus: v.focus,
      ...(v.pending ? { pending: true } : {}),
      ...(v.retold ? { retold: true } : {}),
    };
    if (
      v.completed !== undefined ||
      v.next !== undefined ||
      v.interval !== undefined ||
      v.result !== undefined
    ) {
      if (
        !stamp(v.completed) ||
        !stamp(v.next) ||
        ![0, 1, 3, 7, 14].includes(v.interval!) ||
        !['original', 'supported', 'self', 'again'].includes(v.result!)
      )
        throw invalid();
      Object.assign(entry, {
        completed: v.completed,
        next: v.next,
        interval: v.interval,
        result: v.result,
      });
    }
    records[key] = entry;
  }
  return {
    version: c.version,
    id: c.id,
    title: c.title.trim(),
    pages,
    current: c.current,
    updated: c.updated,
    records,
  };
}
export function importBook(data: unknown): Course {
  const container = data as { type: string; course: unknown };
  if (container?.type !== 'little-by-little-book') throw invalid();
  return { ...parseCourse(container.course), id: crypto.randomUUID(), updated: Date.now() };
}
export function exportBook(course: Course) {
  downloadJSON('book', { type: 'little-by-little-book', course: parseCourse(course) });
}
export function downloadJSON(kind: 'book' | 'proof', data: unknown) {
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download =
    'little-by-little-' + kind + '-' + new Date().toISOString().slice(0, 10) + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 10000);
}

const shelf = 'shelf',
  content = 'pages';
const unavailable = '无法访问本机书架。请保留本页，导出课程备份后再试。';
export const conflict = '另一个页面已更新或移除了这本书。请先导出当前版本，重新打开书架后再继续。';
function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('little-by-little:books', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(shelf, { keyPath: 'id' });
      req.result.createObjectStore(content);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = req.onblocked = () => reject(new Error(unavailable));
  });
}

async function transact<T>(
  mode: IDBTransactionMode,
  work: (
    details: IDBObjectStore,
    pages: IDBObjectStore,
    set: (result: T) => void,
    stop: () => void,
  ) => void,
) {
  const db = await database().catch(() => {
    throw new Error(unavailable);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction([shelf, content], mode);
      let result: T,
        reason = unavailable;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(new Error(reason));
      work(
        tx.objectStore(shelf),
        tx.objectStore(content),
        (data) => {
          result = data;
        },
        () => {
          reason = conflict;
          tx.abort();
        },
      );
    });
  } finally {
    db.close();
  }
}

export function bookshelf() {
  return transact<BookRecord[]>('readonly', (details, _pages, set) => {
    const req = details.getAll();
    req.onsuccess = () => set((req.result as BookRecord[]).sort((a, b) => b.updated - a.updated));
  });
}
export async function openBook(id: string) {
  const entry = await transact<unknown>('readonly', (details, pages, set) => {
    const first = details.get(id),
      second = pages.get(id);
    second.onsuccess = () => set({ ...first.result, pages: second.result });
  });
  return parseCourse(entry);
}
export function saveBook(course: Course, total: number, expected?: number, corrected = false) {
  const { pages, ...fields } = course;
  const record: BookRecord = { ...fields, size: pages.length, total };
  return transact<BookRecord>('readwrite', (details, content, set, stop) => {
    const found = details.get(course.id);
    found.onsuccess = () => {
      if (found.result?.updated !== expected) return stop();
      // Keep source and progress in the same transaction when editing.
      if (expected === undefined) content.add(pages, course.id);
      else if (corrected) content.put(pages, course.id);
      details.put(record);
      set(record);
    };
  });
}
export function removeBook(id: string, expected: number) {
  return transact<void>('readwrite', (details, pages, set, stop) => {
    const found = details.get(id);
    found.onsuccess = () => {
      if (found.result?.updated !== expected) return stop();
      details.delete(id);
      pages.delete(id);
      set();
    };
  });
}
