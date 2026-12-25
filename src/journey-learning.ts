import { officeLab } from './office-lab';
import { lifeJourneys } from './life-content';
import type { LearningGoal } from './knowledge';
import { stageRecallTerms } from './context-practice';
import type { LearningJourney } from './journey-schema';
export type StageAttempt = {
  learningVersion?: 2;
  outputMode?: 'supported' | 'reviewed' | 'self-checked';
  outputText?: string;
  outputHinted?: boolean;
  outputDue?: number;
  outputPractice?: {
    hint: boolean;
    text?: string;
    result?: 'reviewed' | 'self' | 'supported' | 'retry';
    at?: number;
  };
  transfer?: { text: string; hint: number; checked: boolean };
  transferActive?: boolean;
  hinted?: string[];
  firstChecks?: { vocabulary: boolean; listening: boolean; output: boolean };
  phase: number;
  seen: string[];
  recognized: string[];
  mistakes: number;
  listening: boolean;
  cloze: boolean;
  imitated: boolean;
  output: boolean;
  completed: boolean;
  at: number;
};
// The original completion is the permanent prerequisite. Keep only the latest
// retry alongside it, so replays never unlock or revoke other stages.
export type StageProgress = StageAttempt & { replay?: StageAttempt };
export type JourneyProgress = { stage: number; stages: Record<string, StageProgress>; at: number };
export type JourneyRecords = Record<string, JourneyProgress>;
export const freshStage = (): StageProgress => ({
  firstChecks: { vocabulary: true, listening: true, output: true },
  phase: 0,
  seen: [],
  recognized: [],
  mistakes: 0,
  listening: false,
  cloze: false,
  imitated: false,
  output: false,
  completed: false,
  at: Date.now(),
});
export function stageAttempt(record?: StageProgress): StageAttempt {
  return record?.replay ?? record ?? freshStage();
}
export function restartStage(record?: StageProgress): StageProgress {
  const attempt: StageAttempt = { ...freshStage(), learningVersion: 2 };
  return record?.completed ? { ...record, replay: attempt } : attempt;
}
export function patchStage(
  record: StageProgress | undefined,
  patch: Partial<StageAttempt>,
  now = Date.now(),
): StageProgress {
  const attempt: StageAttempt = { ...stageAttempt(record), learningVersion: 2, ...patch, at: now };
  if (patch.completed) {
    if (
      attempt.outputMode === 'self-checked' ||
      attempt.outputMode === 'supported' ||
      attempt.outputHinted
    )
      attempt.outputDue = patch.outputDue ?? now + 600000;
    else delete attempt.outputDue;
  }
  if (!record?.replay) return attempt;
  const result = { ...record, replay: attempt };
  if (attempt.completed) {
    if (attempt.outputDue !== undefined) result.outputDue = attempt.outputDue;
    else delete result.outputDue;
  }
  return result;
}
export function isStageUnlocked(
  journey: LearningJourney,
  stages: JourneyProgress['stages'],
  index: number,
) {
  return (
    !!journey.stages[index] && journey.stages.slice(0, index).every((s) => stages[s.id]?.completed)
  );
}
export function dueResponses(records: JourneyRecords = {}, now = Date.now()) {
  return [...lifeJourneys, officeLab]
    .flatMap((journey) =>
      journey.stages.flatMap((stage, index) => {
        const stages = records[journey.id]?.stages;
        const saved = stages?.[stage.id];
        if (!saved || !isStageUnlocked(journey, stages, index)) return [];
        const attempt = stageAttempt(saved);
        return attempt.completed && attempt.outputDue !== undefined && attempt.outputDue <= now
          ? [{ journey, stage, attempt, due: attempt.outputDue }]
          : [];
      }),
    )
    .sort((a, b) => a.due - b.due);
}
export function practiceResponse(
  records: JourneyRecords,
  journeyId: string,
  stageId: string,
  action: 'hint' | 'reviewed' | 'self' | 'retry',
  text = '',
  now = Date.now(),
  firstSelfCheck = false,
): JourneyRecords {
  const progress = records[journeyId];
  const saved = progress?.stages[stageId];
  if (!saved) return records;
  const attempt = stageAttempt(saved);
  if (!attempt.completed || attempt.outputDue === undefined || attempt.outputDue > now)
    return records;
  const hint =
    action === 'hint' || (!!attempt.outputPractice?.hint && !(firstSelfCheck && action === 'self'));
  const result =
    action === 'hint' ? undefined : action === 'retry' ? 'retry' : hint ? 'supported' : action;
  const next = patchStage(
    saved,
    action === 'hint'
      ? {
          outputPractice: { ...attempt.outputPractice, hint: true },
        }
      : {
          outputDue:
            result === 'reviewed' ? undefined : now + (result === 'self' ? 86400000 : 600000),
          outputPractice: { hint: false, at: now, result, text: text.slice(0, 1500) },
        },
    now,
  );
  return {
    ...records,
    [journeyId]: { ...progress, stages: { ...progress.stages, [stageId]: next } },
  };
}
export function parseJourneys(value: unknown, known: (id: string) => boolean): JourneyRecords {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).length > 200
  )
    throw new Error('生活过程记录无效');
  const result: JourneyRecords = {};
  const finite = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  for (const [id, raw] of Object.entries(value)) {
    const r = raw as JourneyProgress;
    if (
      !known(id) ||
      !r ||
      !Number.isInteger(r.stage) ||
      r.stage < 0 ||
      r.stage > 10 ||
      !finite(r.at) ||
      !r.stages ||
      typeof r.stages !== 'object' ||
      Array.isArray(r.stages) ||
      Object.keys(r.stages).length > 10
    )
      throw new Error('过程位置无效');
    const life = [...lifeJourneys, officeLab].find((j) => j.id === id);
    if (life && r.stage >= life.stages.length) throw new Error('阶段位置无效');
    const stages: JourneyProgress['stages'] = {};
    function readAttempt(sid: string, p: StageAttempt): StageAttempt {
      if (
        !/^[a-z0-9-]{1,100}$/.test(sid) ||
        (life && !life.stages.some((s) => s.id === sid)) ||
        !p ||
        !Number.isInteger(p.phase) ||
        p.phase < 0 ||
        p.phase > 6 ||
        !Number.isInteger(p.mistakes) ||
        p.mistakes < 0 ||
        p.mistakes > 100000 ||
        !finite(p.at) ||
        !['seen', 'recognized'].every(
          (k) =>
            Array.isArray(p[k as 'seen']) &&
            p[k as 'seen'].length <= 100 &&
            p[k as 'seen'].every((w) => typeof w === 'string' && w.length <= 200),
        ) ||
        !['listening', 'cloze', 'imitated', 'output', 'completed'].every(
          (k) => typeof p[k as 'listening'] === 'boolean',
        )
      )
        throw new Error('过程练习记录无效');
      if (
        p.completed &&
        (!p.listening || !p.cloze || !p.output || !p.imitated || p.recognized.length === 0)
      )
        throw new Error('阶段缺少练习证据');
      const definition = life?.stages.find((s) => s.id === sid);
      if (p.learningVersion !== undefined && p.learningVersion !== 2)
        throw new Error('教学记录版本无效');
      if (
        p.outputMode !== undefined &&
        !['supported', 'reviewed', 'self-checked'].includes(p.outputMode)
      )
        throw new Error('表达证据无效');
      if (
        p.outputText !== undefined &&
        (typeof p.outputText !== 'string' || p.outputText.length > 1500)
      )
        throw new Error('表达记录无效');
      const practice = p.outputPractice;
      if (
        practice !== undefined &&
        (!practice ||
          typeof practice.hint !== 'boolean' ||
          (practice.text !== undefined &&
            (typeof practice.text !== 'string' || practice.text.length > 1500)) ||
          (practice.result !== undefined &&
            !['self', 'supported', 'reviewed', 'retry'].includes(practice.result)) ||
          (practice.at !== undefined && !finite(practice.at)))
      )
        throw new Error('表达复习记录无效');
      if (
        (p.outputHinted !== undefined && typeof p.outputHinted !== 'boolean') ||
        (p.outputDue !== undefined && !finite(p.outputDue)) ||
        (p.transferActive !== undefined && typeof p.transferActive !== 'boolean') ||
        (p.transfer !== undefined &&
          (!p.transfer ||
            typeof p.transfer.text !== 'string' ||
            p.transfer.text.length > 500 ||
            !Number.isInteger(p.transfer.hint) ||
            p.transfer.hint < 0 ||
            p.transfer.hint > 3 ||
            typeof p.transfer.checked !== 'boolean'))
      )
        throw new Error('换境练习记录无效');
      if (
        p.hinted !== undefined &&
        (!Array.isArray(p.hinted) ||
          p.hinted.length > 100 ||
          p.hinted.some((term) => typeof term !== 'string' || term.length > 200) ||
          new Set(p.hinted).size !== p.hinted.length)
      )
        throw new Error('提示记录无效');
      if (definition) {
        const terms = [
          ...definition.words.map((w) => w[0]),
          ...definition.expressions.map((e) => e[0]),
        ];
        if (
          [...p.seen, ...p.recognized].some((w) => !terms.includes(w)) ||
          new Set(p.seen).size !== p.seen.length ||
          new Set(p.recognized).size !== p.recognized.length ||
          (p.hinted || []).some((term) => !stageRecallTerms(definition).includes(term)) ||
          (p.completed &&
            (p.phase !== 6 ||
              !(p.learningVersion === 2 ? stageRecallTerms(definition) : terms).every((w) =>
                p.recognized.includes(w),
              ) ||
              !definition.words.every((w) => p.seen.includes(w[0]))))
        )
          throw new Error('阶段词语证据无效');
      }
      return {
        ...(p.learningVersion === 2 ? { learningVersion: 2 as const } : {}),
        ...(p.outputMode ? { outputMode: p.outputMode } : {}),
        ...(p.outputText !== undefined ? { outputText: p.outputText } : {}),
        ...(p.outputHinted !== undefined ? { outputHinted: p.outputHinted } : {}),
        ...(p.outputDue !== undefined ? { outputDue: p.outputDue } : {}),
        ...(practice
          ? {
              outputPractice: {
                hint: practice.hint,
                text: practice.text,
                result: practice.result,
                at: practice.at,
              },
            }
          : {}),
        ...(p.transferActive !== undefined ? { transferActive: p.transferActive } : {}),
        ...(p.transfer
          ? {
              transfer: {
                text: p.transfer.text,
                hint: p.transfer.hint,
                checked: p.transfer.checked,
              },
            }
          : {}),
        ...(p.hinted !== undefined ? { hinted: [...p.hinted] } : {}),
        ...(p.firstChecks
          ? {
              firstChecks: Object.fromEntries(
                ['vocabulary', 'listening', 'output'].map((key) => {
                  const value = p.firstChecks?.[key as 'vocabulary'];
                  if (typeof value !== 'boolean') throw new Error('首次练习证据无效');
                  return [key, value];
                }),
              ) as NonNullable<StageProgress['firstChecks']>,
            }
          : {}),
        phase: p.phase,
        seen: [...p.seen],
        recognized: [...p.recognized],
        mistakes: p.mistakes,
        listening: p.listening,
        cloze: p.cloze,
        imitated: p.imitated,
        output: p.output,
        completed: p.completed,
        at: p.at,
      };
    }
    for (const [sid, p] of Object.entries(r.stages)) {
      const original = readAttempt(sid, p);
      if (p.replay !== undefined && !original.completed) throw new Error('阶段重练缺少完成记录');
      stages[sid] =
        p.replay === undefined ? original : { ...original, replay: readAttempt(sid, p.replay) };
    }
    let stage = r.stage;
    if (life && !isStageUnlocked(life, stages, stage)) {
      // Older versions could reset an earlier stage, then jump past it via a
      // completed neighbour. Resume the gap. Never fabricate completion.
      const earlier = life.stages.slice(0, stage);
      if (earlier.some((s) => !stages[s.id]) || !stages[earlier[stage - 1].id]?.completed)
        throw new Error('阶段先修记录不完整');
      stage = earlier.findIndex((s) => !stages[s.id].completed);
    }
    result[id] = { stage, stages, at: r.at };
  }
  return result;
}
export function journeyPlan(records: JourneyRecords, goal: LearningGoal, minutes: number) {
  const preferred = goal === 'business' ? 'office-day' : 'commute';
  const ordered = [...lifeJourneys].sort(
    (a, b) => Number(b.id === preferred) - Number(a.id === preferred),
  );
  const active = ordered.filter(
    (j) => !j.stages.every((s) => records[j.id]?.stages[s.id]?.completed),
  );
  const drafts = ordered
    .flatMap((journey) => {
      const stages = records[journey.id]?.stages;
      if (!stages) return [];
      return journey.stages.flatMap((s, index) => {
        const saved = stages[s.id];
        if (!saved || !isStageUnlocked(journey, stages, index)) return [];
        const attempt = stageAttempt(saved);
        return !attempt.completed || (attempt.transferActive && !attempt.transfer?.checked)
          ? [{ journey, index, at: attempt.at }]
          : [];
      });
    })
    .sort((a, b) => b.at - a.at);
  const draft = drafts[0];
  const recent = active
    .filter((j) => records[j.id])
    .sort((a, b) => records[b.id].at - records[a.id].at)[0];
  const journey = draft?.journey || recent || active[0] || ordered[0];
  const index =
    draft?.index ?? journey.stages.findIndex((s) => !records[journey.id]?.stages[s.id]?.completed);
  const stage = Math.max(0, index);
  return {
    journey,
    resuming: !!draft,
    stage,
    upcoming: journey.stages.slice(stage, stage + Math.max(1, Math.floor(minutes / 10))),
    allDone: active.length === 0,
  };
}
export function equivalentOutput(input: string, answer: string, equivalents: string[]) {
  const normalize = (s: string) =>
    s
      .trim()
      .toLowerCase()
      .replace(/[.!?]+$/, '')
      .replace(/\b(i’m|i'm)\b/g, 'i am')
      .replace(/\b(i’ll|i'll)\b/g, 'i will')
      .replace(/\s+/g, ' ');
  return [answer, ...equivalents].some((s) => normalize(s) === normalize(input));
}
export function guidedFirstScore(stages: StageProgress[]) {
  return ['vocabulary', 'listening', 'output'].reduce(
    (sum, key) =>
      sum + Number(stages.every((p) => p.firstChecks?.[key as 'vocabulary'] ?? p.mistakes === 0)),
    0,
  );
}
