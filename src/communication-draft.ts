import type { CommunicationScene } from './scene-schema';

// Session only. Never store custom prompts, model replies, evaluation or consent in a draft.
const prefix = 'little-by-little:communication-draft:v1:';
export type CommunicationDraft = {
  dialogue?: 'scene';
  answers: { text: string; revised: boolean }[];
  answer: string;
  revised: boolean;
  mistakes: number;
  score: number;
};

export function communicationDraftKey(
  scene: CommunicationScene,
  courseId: string | undefined,
  advanced: boolean,
) {
  if (scene.source === 'ai' || (scene.customization && !scene.knowledgeIds?.length)) return;
  const route = courseId
    ? `course-${courseId}`
    : scene.knowledgeIds?.length
      ? `knowledge-${scene.knowledgeIds[0]}`
      : `scene-${scene.id}`;
  return `${prefix}${advanced ? 'C1' : 'B2'}:${route}`;
}

export function readCommunicationDraft(key: string | undefined, rounds: number) {
  if (!key) return;
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw || raw.length > 80000) return;
    const data: CommunicationDraft = JSON.parse(raw);
    if (
      !data ||
      !Array.isArray(data.answers) ||
      data.answers.length >= rounds ||
      !data.answers.every(
        (a) =>
          a &&
          typeof a.text === 'string' &&
          a.text.trim() &&
          a.text.length <= 1500 &&
          typeof a.revised === 'boolean',
      ) ||
      typeof data.answer !== 'string' ||
      data.answer.length > 1500 ||
      typeof data.revised !== 'boolean' ||
      !Number.isInteger(data.mistakes) ||
      data.mistakes < 0 ||
      data.mistakes > 100000 ||
      !Number.isInteger(data.score) ||
      data.score < 0 ||
      data.score > 2
    )
      return;
    return {
      ...(data.dialogue === 'scene' ? { dialogue: 'scene' as const } : {}),
      answers: data.answers.map(({ text, revised }) => ({ text, revised })),
      answer: data.answer,
      revised: data.revised,
      mistakes: data.mistakes,
      score: data.score,
    };
  } catch {
    return;
  }
}

export function saveCommunicationDraft(key: string, draft?: CommunicationDraft) {
  try {
    if (draft) {
      sessionStorage.setItem(
        key,
        JSON.stringify({
          ...(draft.dialogue === 'scene' ? { dialogue: 'scene' } : {}),
          answers: draft.answers.map(({ text, revised }) => ({ text, revised })),
          answer: draft.answer,
          revised: draft.revised,
          mistakes: draft.mistakes,
          score: draft.score,
        }),
      );
    } else {
      sessionStorage.removeItem(key);
    }
    return true;
  } catch {
    // A blocked or full storage area must never prevent completing a conversation.
    return false;
  }
}

export function clearCommunicationDrafts() {
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const key = sessionStorage.key(i);
      if (key?.startsWith(prefix)) sessionStorage.removeItem(key);
    }
  } catch {
    // Session storage is optional, including when restoring a local backup.
  }
}
