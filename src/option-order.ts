// Adapted lessons all use "guided" as their persisted stage. They still need
// distinct question identities, without changing progress or prerequisite IDs.
// Terminate only these new keys with a zero byte for one final mixing step.
export function questionKey(journeyId: string, stageId: string) {
  return stageId === 'guided' ? journeyId + '\0' : stageId;
}

export function exerciseOptions(question: {
  options?: string[];
  prompt: string;
  english?: string;
}) {
  return optionOrder(
    question.options ?? [],
    question.prompt + '\n' + (question.english ?? '') + '\0',
    'exercise',
  );
}

export function dialogueOptions(options: string[], route: string, round: number) {
  return optionOrder(options, route + '/' + round + '\0', 'dialogue');
}

// Same question, same order after a refresh. Different tasks use different keys.
export function optionOrder(options: string[], key: string, kind = 'recall') {
  const ordered = [...options];
  let seed = 2166136261;
  for (const char of kind + '/' + key) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
  for (let i = ordered.length - 1; i > 0; i--) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    const j = (seed >>> 0) % (i + 1);
    [ordered[i], ordered[j]] = [ordered[j], ordered[i]];
  }
  return ordered;
}
