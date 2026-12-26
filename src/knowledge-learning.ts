import { knowledgeEntries, coreKnowledgeEntries, type LearningGoal } from './knowledge';
import { confusionIndex } from './recall';
export type KnowledgeRecord = {
  saved: boolean;
  understood: boolean;
  practices: number;
  due: number;
  interval: number;
  lastOutput: string;
  introducedAt?: number;
  recognizedAt?: number;
  recognitions?: number;
  recalls?: number;
  selections?: number;
  lapses?: number;
  pendingHint?: boolean;
  confusedWith?: number;
  assisted?: number;
};
export const personalWordLimit = 200;
export type KnowledgeState = {
  goal: LearningGoal;
  records: Record<string, KnowledgeRecord>;
  words?: { term: string; context: string; zh: string }[];
};
export const freshKnowledge = (): KnowledgeState => ({ goal: 'work', records: {} });
export function parseKnowledge(value: unknown): KnowledgeState {
  if (!value || typeof value !== 'object') throw new Error('知识记录无效');
  const v = value as KnowledgeState;
  if (
    !['ielts', 'toefl', 'business', 'work', 'daily'].includes(v.goal) ||
    !v.records ||
    typeof v.records !== 'object' ||
    Array.isArray(v.records)
  )
    throw new Error('知识目标无效');
  const records: KnowledgeState['records'] = {};
  for (const [id, r] of Object.entries(v.records)) {
    if (
      !knowledgeEntries.some((e) => e.id === id) ||
      !r ||
      typeof r.saved !== 'boolean' ||
      typeof r.understood !== 'boolean' ||
      !Number.isInteger(r.practices) ||
      r.practices < 0 ||
      r.practices > 100000 ||
      !Number.isFinite(r.due) ||
      r.due < 0 ||
      ![0, 1, 3, 7, 14].includes(r.interval) ||
      (r.pendingHint !== undefined && typeof r.pendingHint !== 'boolean') ||
      (r.confusedWith !== undefined && ![0, 1, 2].includes(r.confusedWith)) ||
      typeof r.lastOutput !== 'string' ||
      r.lastOutput.length > 1500
    )
      throw new Error('知识记录格式无效');
    records[id] = {
      saved: r.saved,
      understood: r.understood,
      practices: r.practices,
      due: r.due,
      interval: r.interval,
      lastOutput: r.lastOutput,
      ...(r.pendingHint ? { pendingHint: true } : {}),
      ...(r.confusedWith !== undefined ? { confusedWith: r.confusedWith } : {}),
      ...Object.fromEntries(
        [
          'introducedAt',
          'recognizedAt',
          'recognitions',
          'recalls',
          'selections',
          'lapses',
          'assisted',
        ]
          .filter((k) => r[k as 'introducedAt'] !== undefined)
          .map((k) => {
            const n = r[k as 'introducedAt'];
            if (
              typeof n !== 'number' ||
              !Number.isFinite(n) ||
              n < 0 ||
              (['recognitions', 'recalls', 'selections', 'lapses', 'assisted'].includes(k) &&
                (!Number.isInteger(n) || n > 100000))
            )
              throw new Error('词语学习证据无效');
            return [k, n];
          }),
      ),
    };
  }
  const words = v.words === undefined ? undefined : v.words;
  if (
    words !== undefined &&
    (!Array.isArray(words) ||
      words.length > personalWordLimit ||
      !words.every(
        (w) =>
          w &&
          ['term', 'context', 'zh'].every(
            (k) =>
              typeof w[k as keyof typeof w] === 'string' && w[k as keyof typeof w].length <= 1500,
          ) &&
          w.term.trim(),
      ))
  )
    throw new Error('个人词库格式无效');
  return {
    goal: v.goal,
    records,
    ...(words ? { words: words.map((w) => ({ term: w.term, context: w.context, zh: w.zh })) } : {}),
  };
}
export function nextReview(interval: number, now: number) {
  const days = interval === 0 ? 1 : interval === 1 ? 3 : interval === 3 ? 7 : 14;
  return { interval: days, due: now + days * 86400000 };
}
export function shortReview(record: { interval: number; due: number }, now: number) {
  const due = now + 600000;
  return {
    interval: 0,
    due: record.interval === 0 && record.due > now ? Math.min(record.due, due) : due,
  };
}
export function dueWordIds(s?: KnowledgeState, now = Date.now()) {
  if (!s) return [];
  return Object.entries(s.records)
    .filter(([, r]) => (r.introducedAt !== undefined || r.understood) && r.due > 0 && r.due <= now)
    .map(([id]) => id);
}
export function recordKnowledge(
  s: KnowledgeState,
  id: string,
  action:
    | 'save'
    | 'remove'
    | 'understand'
    | 'practice'
    | 'again'
    | 'discover'
    | 'recognize'
    | 'recall'
    | 'select'
    | 'hint'
    | 'assisted'
    | 'miss',
  output = '',
  now = Date.now(),
): KnowledgeState {
  const entry = knowledgeEntries.find((e) => e.id === id);
  if (!entry) return s;
  const r = s.records[id] || {
    saved: false,
    understood: false,
    practices: 0,
    due: 0,
    interval: 0,
    lastOutput: '',
  };
  const next = { ...r };
  if (action === 'hint') next.pendingHint = true;
  if (action === 'recall') {
    if (!r.pendingHint) {
      next.recalls = (r.recalls || 0) + 1;
      delete next.confusedWith;
    }
    action = 'recognize';
  }
  if (action === 'select') {
    next.selections = (r.selections || 0) + 1;
    action = 'assisted';
  }
  if (action === 'recognize' && r.pendingHint) action = 'assisted';
  if (action === 'recognize' || action === 'miss' || action === 'assisted') delete next.pendingHint;
  if (action === 'discover') next.introducedAt ??= now;
  if ((action === 'recognize' || action === 'practice') && r.due <= now)
    Object.assign(next, nextReview(r.interval, now));
  if (action === 'recognize') {
    next.understood = true;
    next.introducedAt ??= now;
    next.recognitions = (r.recognitions || 0) + 1;
    next.recognizedAt = now;
  }
  if (action === 'miss' || action === 'assisted') {
    next.introducedAt ??= now;
    if (action === 'miss') {
      next.lapses = (r.lapses || 0) + 1;
      const index = confusionIndex(entry.term, output);
      if (index !== undefined) next.confusedWith = index;
    } else next.assisted = (r.assisted || 0) + 1;
    Object.assign(next, shortReview(r, now));
  }
  if (action === 'save' || action === 'remove') next.saved = action === 'save';
  if (action === 'understand') {
    next.introducedAt ??= now;
    next.understood = true;
    if (!r.due) next.due = now;
  }
  if (action === 'practice') {
    // A completed application includes the scenario's meaning/listening checks.
    next.understood = true;
    next.introducedAt ??= now;
    next.practices++;
    next.lastOutput = output.slice(0, 1500);
  }
  if (action === 'again' && !(r.interval === 0 && r.due > now)) {
    next.interval = 0;
    next.due = now;
  }
  return { ...s, records: { ...s.records, [id]: next } };
}
export function knowledgePlan(s: KnowledgeState, advanced = false, now = Date.now()) {
  const pool = coreKnowledgeEntries.filter((e) => e.goals.includes(s.goal));
  const due = pool.filter((e) => s.records[e.id]?.understood && s.records[e.id].due <= now);
  const newUnits = pool
    .filter((e) => !s.records[e.id]?.understood)
    .sort((a, b) =>
      advanced
        ? Number(b.level === 'C1') - Number(a.level === 'C1')
        : Number(a.level === 'C1') - Number(b.level === 'C1'),
    );
  return { due, next: due[0] || newUnits[0], upcoming: [...due, ...newUnits].slice(0, 3) };
}
