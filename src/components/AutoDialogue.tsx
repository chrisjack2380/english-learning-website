import { replyTranslations } from '../translations';
import { useState } from 'react';
import { Speak } from './Speech';
import { LearningText } from './KnowledgeContext';
export function AutoDialogue({
  text,
  zh = '',
  role = '角色',
  auto = true,
  hideEnglish = false,
  onReveal,
}: {
  text: string;
  zh?: string;
  role?: string;
  auto?: boolean;
  hideEnglish?: boolean;
  onReveal?: () => void;
}) {
  const translation = zh || replyTranslations[text] || '';
  const [index, setIndex] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [showEnglish, setShowEnglish] = useState(!hideEnglish);
  const [translate, setTranslate] = useState(false);
  const parts = text.split(/(?<=[.!?])\s+/);
  let offset = 0;
  return (
    <div className={`auto-dialogue ${playing ? 'speaking' : ''}`}>
      <span className="role-caption">{role}</span>
      {hideEnglish && (
        <button
          type="button"
          className="text-button"
          aria-expanded={showEnglish}
          onClick={() => {
            if (!showEnglish) onReveal?.();
            setShowEnglish(!showEnglish);
          }}
        >
          {showEnglish ? '收起原文' : '查看原文'}
        </button>
      )}
      <p hidden={!showEnglish} className="synchronized-caption" aria-live="polite">
        {parts.map((p, i) => {
          const start = offset;
          offset += p.length + 1;
          return (
            <span
              className={
                playing && (index === -1 || (index >= start && index < offset)) ? 'spoken-line' : ''
              }
              key={i}
            >
              <LearningText text={p} zh={translation} />{' '}
            </span>
          );
        })}
      </p>
      <Speak
        text={text}
        label={!showEnglish ? '播放英文听力' : undefined}
        auto={auto}
        onBoundary={setIndex}
        onPlaying={setPlaying}
      />
      <button
        type="button"
        className="text-button"
        onClick={() => {
          if (!translate) onReveal?.();
          setTranslate(!translate);
        }}
      >
        {translate ? '隐藏翻译' : '查看翻译'}
      </button>
      {translate && (
        <p>{translation || '这段动态回复尚无审核译文；可点击整句请求你的模型解释。'}</p>
      )}
      {!hideEnglish && <small>可慢速重听。听不到声音时，可查看原文和翻译。</small>}
    </div>
  );
}
