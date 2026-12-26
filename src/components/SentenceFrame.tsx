import { useState } from 'react';
import frames from '../response-frames.json' with { type: 'json' };
import { initials, sameWording } from '../recall';

const authored = new Map(Object.entries(frames));
export function sentenceFrame(sample: string) {
  const pair = authored.get(sample);
  if (pair) {
    const [missing, prompt] = pair;
    const at = sample.indexOf(missing);
    return {
      before: sample.slice(0, at),
      missing,
      after: sample.slice(at + missing.length),
      prompt,
    };
  }
  const words = [...sample.matchAll(/[a-z]+(?:['’-][a-z]+)*/gi)];
  if (!words.length) return;
  // Longer free responses have no single correct wording. Offer only the
  // opening of the example and a short span, not a new required answer.
  const at = words[Math.min(Math.floor(words.length / 3), 4)].index!;
  const last = words[Math.min(Math.floor(words.length / 3) + 1, 5, words.length - 1)];
  const end = last.index! + last[0].length;
  return {
    before: sample.slice(0, at),
    missing: sample.slice(at, end),
    after: sample.slice(end),
    prompt: '先看前后搭配，试着补一小段。可以保留自己的说法。',
  };
}

export function SentenceFrame({
  sample,
  onSupport,
  onUse,
  draft,
  exact = false,
}: {
  sample: string;
  onSupport: () => void;
  onUse: (line: string) => void;
  draft: string;
  exact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState('');
  const [hint, setHint] = useState(0);
  const frame = sentenceFrame(sample);
  if (!frame) return null;
  const full = frame.before + word.trim() + frame.after;
  return (
    <div className="frame-wrap">
      <button
        type="button"
        className="button ghost"
        aria-expanded={open}
        onClick={() => {
          if (!open) onSupport();
          setOpen(!open);
        }}
      >
        {open ? '收起句框' : '用句框搭一句'}
      </button>
      {open && (
        <div className="sentence-frame">
          <p>{exact ? '看看句子前后，补上本课原话中缺少的一段。' : frame.prompt}</p>
          <p lang="en" className="english">
            {frame.before}
            <input
              aria-label="补出句中缺少的部分"
              autoComplete="off"
              maxLength={100}
              value={word}
              spellCheck={false}
              onKeyDown={(ev) => {
                if (ev.key === 'Enter' && !ev.nativeEvent.isComposing) {
                  ev.preventDefault();
                  if (word.trim() && full.length <= 1500) {
                    onUse(full);
                    setOpen(false);
                  }
                }
              }}
              onChange={(ev) => setWord(ev.target.value)}
              size={Math.min(20, Math.max(8, word.length + 1))}
            />
            {frame.after}
          </p>
          <div className="row wrap">
            {hint < 2 && (
              <button type="button" className="text-button" onClick={() => setHint(hint + 1)}>
                {hint ? '对照原句片段' : '看首字母'}
              </button>
            )}
            {hint > 0 && (
              <strong lang="en">{hint === 1 ? initials(frame.missing) : frame.missing}</strong>
            )}
          </div>
          {hint === 2 && word.trim() && (
            <p role="status">
              {sameWording(word, frame.missing)
                ? '和例句一致。'
                : exact
                  ? '与原文片段不同。请检查用词。'
                  : '和示范不同。可以保留自己的表达，再对照意思。'}
            </p>
          )}
          <button
            type="button"
            className="button primary"
            disabled={!word.trim() || full.length > 1500}
            onClick={() => {
              onUse(full);
              setOpen(false);
            }}
          >
            {draft.trim() ? '用这句话替换草稿' : '带到回答里继续修改'}
          </button>
          <p className="muted small-text">句框帮助你起步，完成后记为借助练习。</p>
        </div>
      )}
    </div>
  );
}
