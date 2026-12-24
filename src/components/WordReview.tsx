import { useRef, useState } from 'react';
import { contextRecall } from '../context-practice';
import { knowledgeEntries, reviewAlternatives } from '../knowledge';
import { dueWordIds, recordKnowledge } from '../knowledge-learning';
import { useKnowledge } from './KnowledgeContext';
import { Speak } from './Speech';
import { optionOrder } from '../option-order';
export function WordReview() {
  const k = useKnowledge();
  const [queue, setQueue] = useState(() => dueWordIds(k.state));
  const heading = useRef<HTMLHeadingElement>(null);
  const [index, setIndex] = useState(0),
    [choice, setChoice] = useState(''),
    [feedback, setFeedback] = useState(''),
    [checked, setChecked] = useState(false),
    [hint, setHint] = useState(false);
  const e = knowledgeEntries.find((e) => e.id === queue[index]);
  const recall = e && contextRecall(e, reviewAlternatives(e));
  const assisted = !!(e && k.state.records[e.id]?.pendingHint);
  return (
    <section className="card word-review">
      <h2 ref={heading} tabIndex={-1}>
        场景词语复习
      </h2>
      {e && recall ? (
        <>
          <p>
            主动回忆 {index + 1} / {queue.length}
          </p>
          <p>{recall.prompt}</p>
          {recall.clue && <p>{recall.clue}</p>}
          <h3 lang={e.term === e.example ? 'zh-CN' : 'en'}>{recall.line}</h3>
          {!checked && (
            <>
              <button
                className="text-button"
                aria-expanded={hint}
                onClick={() => {
                  if (!hint && !assisted) k.update(recordKnowledge(k.state, e.id, 'hint'));
                  setHint(!hint);
                }}
              >
                {hint ? '收起提示' : '需要一点提示'}
              </button>
              {assisted && <p className="muted small-text">这题用过提示，答对后会安排短期巩固。</p>}
              {hint && <p className="note">{recall.hint}</p>}
            </>
          )}
          <div className="guided-options" role="group" aria-label="词语复习选项">
            {optionOrder(recall.options, e.id, 'word-review').map((o) => (
              <button
                key={o}
                disabled={checked}
                aria-pressed={choice === o}
                onClick={() => setChoice(o)}
              >
                {o}
              </button>
            ))}
          </div>
          {checked ? (
            <>
              <p className="note" role="status">
                {feedback}
              </p>
              <p lang="en">{e.example}</p>
              <p>{e.translation}</p>
              <Speak text={e.example} />
              <button
                className="button primary"
                onClick={() => {
                  setIndex(index + 1);
                  setChecked(false);
                  setChoice('');
                  setFeedback('');
                  setHint(false);
                  heading.current?.focus();
                }}
              >
                继续词语复习
              </button>
            </>
          ) : (
            <button
              className="button primary"
              disabled={!choice}
              onClick={() => {
                const right = choice === recall.answer;
                const event = !right ? 'miss' : assisted ? 'assisted' : 'recognize';
                k.update(recordKnowledge(k.state, e.id, event));
                setFeedback(
                  event === 'recognize'
                    ? `独立回忆正确。这里用 ${e.term}（${e.zh}）。`
                    : `${right ? '借助提示答对了。' : '再看一次原句。'} 这里用 ${e.term}（${e.zh}）。已安排 10 分钟内再练。`,
                );
                setChecked(true);
              }}
            >
              检查词语回忆
            </button>
          )}
        </>
      ) : (
        <>
          <p>
            {queue.length ? '本轮词语复习已记录。' : '当前没有到期词语。'}
            辨认正确与自主使用分别记录。
          </p>
          <button
            className="text-button"
            onClick={() => {
              setQueue(
                knowledgeEntries
                  .filter(
                    (e) =>
                      k.state.records[e.id]?.introducedAt ||
                      k.state.records[e.id]?.saved ||
                      k.state.records[e.id]?.understood,
                  )
                  .map((e) => e.id),
              );
              setIndex(0);
              setChoice('');
              setChecked(false);
              setHint(false);
              heading.current?.focus();
            }}
          >
            提前回忆词库中的词语
          </button>
        </>
      )}
    </section>
  );
}
