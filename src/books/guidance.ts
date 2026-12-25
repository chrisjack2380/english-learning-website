import { quote, subjectWords, type Segment } from './course';

// The coaching text is ours. Every English cue is a contiguous, verifiable
// source span. These are reading prompts, never translations or grades.
const signals = [
  [
    /\b(?:not|never|no|neither|without|cannot|[a-z]+n['’]t)\b/i,
    '否定与范围',
    '哪一点被否定或排除了？转述时保留它的范围。',
  ],
  [
    /\b(?:if|unless|until|provided that|as long as|only when|in case)\b/i,
    '条件与边界',
    '什么情况下或到什么时候才成立？把限制也说出来。',
  ],
  [
    /\b(?:may|might|could|possibly|perhaps|probably|likely|seems?|must|should|would)\b/i,
    '语气',
    '这是请求、推测还是要求？留意肯定程度。',
  ],
  [
    /\b(?:\d{1,2}:\d{2}(?:\s*[ap]\.?m\.?)?|(?:at|by|from|before|after|since|around|until)\s+(?:(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?:\s+(?:ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|(?:twenty|thirty|forty|fifty)(?:[ -](?:one|two|three|four|five|six|seven|eight|nine))?|o['’]clock))?|\d{1,2}(?:\s*[ap]\.?m\.?)?|noon|midnight)|(?:mon|tues|wednes|thurs|fri|satur|sun)day|yesterday|today|tomorrow|tonight|morning|afternoon|evening)\b/i,
    '时间',
    '事情在什么时候发生？留意时间前的介词。',
  ],
  [
    /\b(?:\d+(?:[.,]\d+)*|one|two|three|four|five|six|seven|eight|nine|ten|half|twice|fewer|more|less|both)\b/i,
    '数量或编号',
    '这个数字或数量修饰什么？单位或对象有变化吗？',
  ],
  [
    /\b(?:because|although|but|however|therefore|even though|so that|instead of|whereas)\b/i,
    '句间关系',
    '前后两部分是什么关系？留意原因、转折或目的。',
  ],
  [
    /\b(?:what|where|when|why|how|which|who|whose)\b/i,
    '信息焦点',
    '这个词指向什么信息？试着从上下文找依据。',
  ],
] as const;
export function readingCues(line: string) {
  const marked: Segment[] = [];
  return signals
    .flatMap(([pattern, label, prompt]) => {
      const found = [...line.matchAll(new RegExp(pattern, 'gi'))].find(
        (m) => !marked.some((s) => m.index < s.end && m.index + m[0].length > s.start),
      );
      if (!found) return [];
      marked.push({ start: found.index, end: found.index + found[0].length });
      return [{ label, prompt, excerpt: found[0] }];
    })
    .slice(0, 3);
}

// An explicit speaker switch on consecutive lines is enough to offer the
// preceding question as a prompt, never to infer the content of a reply.
export function dialogueCue(text: string, line: Segment) {
  const start = text.lastIndexOf('\n', line.start - 1) + 1;
  const who = /^\s*([A-Za-z]{1,20}(?: [A-Za-z]{1,20})?)\s*[:：]\s*$/;
  const role = text.slice(start, line.start).match(who)?.[1];
  if (!role || start === 0) return;
  // Some scans insert a blank line between speaker turns. Keep the
  // preceding nonempty line intact and never cross intervening content.
  let end = start;
  while (end > 0 && /\s/u.test(text[end - 1])) end--;
  const before = text.slice(text.lastIndexOf('\n', end - 1) + 1, end).trim();
  const other = before.match(/^([A-Za-z]{1,20}(?: [A-Za-z]{1,20})?)\s*[:：]\s*.+[?？]["’”]?$/)?.[1];
  if (!other || role.toLowerCase() === other.toLowerCase() || before.length > 320) return;
  return { role, question: before };
}

// A prompt may quote a short Chinese annotation on this exact line.
// Never offer a guessed translation or copy the English answer into the clue.
export function rowNote(text: string, line: Segment) {
  const value = quote(text, line);
  if (subjectWords(value).length > 6 || /[\n?!]/.test(value)) return;
  const start = text.lastIndexOf('\n', line.start - 1) + 1;
  const end = text.indexOf('\n', line.end);
  const left = text.slice(start, line.start);
  const right = text.slice(line.end, end < 0 ? text.length : end);
  // Keep spaces introduced by OCR in the excerpt. Do not truncate an
  // annotation after its first character or modify the original page.
  const han = /[\u3400-\u9fff](?:[ \t　]*[\u3400-\u9fff，、；·]){0,45}/gu;
  // Ignore mixed rows with multiple paired terms rather than present the
  // wrong Chinese phrase as a cue for a neighboring word.
  const before = left.match(han),
    after = right.match(han);
  if ((before && after) || (before && before.length > 1) || (after && after.length > 1)) return;
  if (after && /[a-z]/i.test(right.slice(right.indexOf(after[0]) + after[0].length))) return;
  const middle = after ? right.slice(0, right.indexOf(after[0])) : left;
  if (
    after &&
    /^[^A-Za-z]*$/.test(left) &&
    !/[a-z]{2}/i.test(middle.replace(/\/[^/\n]{1,90}\/|\[[^\]\n]{1,90}\]|\b[a-z]{1,6}\./gi, ''))
  )
    return after[0];
  if (before && !/[a-z]/i.test(left + right)) return before.at(-1);
}

export function bookFrame(line: string, focus: Segment) {
  const words = subjectWords(line);
  if (words.length < 3) return;
  const keep = new Set([words[0].start, focus.start]);
  // Quote the opening and the word already retrieved, hiding every other word.
  let at = 0,
    text = '';
  for (const word of words) {
    text += line.slice(at, word.start);
    text += keep.has(word.start) ? quote(line, word) : '___';
    at = word.end;
  }
  return text + line.slice(at);
}

export function retellingChecks(original: string, version: string) {
  if (!version.trim()) return [];
  // Surface different spellings too ("eight fifteen" vs "8:15").
  // Never treat a different representation as an error.
  const numbers = (s: string) =>
    s
      .toLowerCase()
      .match(
        /\b(?:\d+(?:[.:,]\d+)*|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion|half|quarter|twice)\b/g,
      ) || [];
  const before = numbers(original),
    after = numbers(version);
  const checks = [];
  if (before.join('|') !== after.join('|'))
    checks.push('数字写法、顺序或数量有变化。请核对数值、时间和单位，也可能只是换了写法。');
  if (signals[0][0].test(original) !== signals[0][0].test(version))
    checks.push('否定标记有变化。换一种说法也可能合理，请自行核对意思。');
  return checks;
}
