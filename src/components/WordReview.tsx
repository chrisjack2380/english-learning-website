import { useRef, useState } from 'react';
import { knowledgeEntries } from '../knowledge';
import { dueWordIds, recordKnowledge } from '../knowledge-learning';
import { recallRound } from '../recall';
import { contextRecall } from '../context-practice';
import { useKnowledge } from './KnowledgeContext';
import { Speak } from './Speech';
import { ContrastNotes, RecallTask } from './RecallTask';

export function WordReview() {
  const k = useKnowledge();
  const [queue, setQueue] = useState(() => dueWordIds(k.state));
  const heading = useRef<HTMLHeadingElement>(null);
  const [index, setIndex] = useState(0);
  const [checked, setChecked] = useState<{
    feedback: string;
    answer: string;
    round: number;
    confusedWith?: number;
  } | null>(null);
  const [streak, setStreak] = useState({ independent: 0, assisted: 0, retry: 0 });
  const e = knowledgeEntries.find((e) => e.id === queue[index]);
  const record = e && k.state.records[e.id];
  const round = recallRound(record);
  const assisted = !!record?.pendingHint;
  return (
    <section className="card word-review">
      <h2 ref={heading} tabIndex={-1}>
        场景词语复习
      </h2>
      {e ? (
        <>
          <div className="recall-count">
            <span>
              主动回忆 {index + 1} / {queue.length}
            </span>
            <progress
              className="word-progress"
              aria-label="词语复习进度"
              value={index + Number(!!checked)}
              max={queue.length}
            />
          </div>
          {checked ? (
            <>
              <p className="note" role="status">
                {checked.feedback}
              </p>
              <p className="english" lang="en">
                {e.example}
              </p>
              <p>{e.translation}</p>
              <Speak text={e.example} />
              <ContrastNotes
                entry={e}
                round={checked.round}
                confusedWith={checked.confusedWith}
                picked={checked.answer}
              />
              <button
                className="button primary"
                onClick={() => {
                  setIndex(index + 1);
                  setChecked(null);
                  heading.current?.focus();
                }}
              >
                继续词语复习
              </button>
            </>
          ) : (
            <RecallTask
              key={e.id}
              entry={e}
              review
              round={round}
              confusedWith={record?.confusedWith}
              assisted={assisted}
              onSupport={() => k.update(recordKnowledge(k.state, e.id, 'hint'))}
              onCheck={({ correct, answer, selected, detail }) => {
                const event = !correct
                  ? 'miss'
                  : selected
                    ? 'select'
                    : assisted
                      ? 'assisted'
                      : 'recall';
                const kind = !correct ? 'retry' : selected || assisted ? 'assisted' : 'independent';
                const note =
                  kind === 'independent'
                    ? '独立回忆正确。'
                    : kind === 'assisted'
                      ? selected
                        ? '看选项后辨认正确。'
                        : '借助提示答对了。'
                      : detail || '和课内原词不同，只核对本课用语。';
                k.update(recordKnowledge(k.state, e.id, event, correct ? '' : answer));
                setStreak({ ...streak, [kind]: streak[kind] + 1 });
                setChecked({
                  answer,
                  round,
                  confusedWith: record?.confusedWith,
                  feedback:
                    note +
                    ' 本课目标是 ' +
                    contextRecall(e, []).form +
                    '（' +
                    e.zh +
                    '）。' +
                    (kind === 'independent' ? '' : '已安排 10 分钟内再练。'),
                });
              }}
            />
          )}
        </>
      ) : (
        <>
          <p>
            {queue.length ? '本轮词语复习已记录。' : '当前没有到期词语。'}
            辨认正确与自主使用分别记录。
          </p>
          {queue.length > 0 && (
            <p className="note">
              独立回忆 {streak.independent} · 借助后答对 {streak.assisted} · 再练 {streak.retry}
            </p>
          )}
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
              setChecked(null);
              setStreak({ independent: 0, assisted: 0, retry: 0 });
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
