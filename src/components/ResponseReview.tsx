import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import {
  dueResponses,
  equivalentOutput,
  practiceResponse,
  stageAttempt,
} from '../journey-learning';
import { SentenceFrame } from './SentenceFrame';
import { Speak, VoiceInput } from './Speech';
import { useTeaching } from './TeachingContext';

// This is a short retrieval task for an already studied situation. It never
// changes a course prerequisite, the first attempt, or word mastery.
export function ResponseReview() {
  const { records, update } = useTeaching();
  const [queue] = useState(() => dueResponses(records));
  const [index, setIndex] = useState(0);
  const [draft, setDraft] = useState('');
  const [compare, show] = useState(false);
  const [finished, setFinished] = useState('');
  const [independent, setIndependent] = useState(false);
  const item = queue[index];
  if (!queue.length) return null;
  if (!item)
    return (
      <p className="note" role="status">
        这一轮的回应已记录。自主核对的说法不作语义评分。
      </p>
    );
  const { journey, stage } = item;
  const { output } = stage;
  const saved = stageAttempt(records[journey.id].stages[stage.id]);
  const helped = !!saved.outputPractice?.hint && !(compare && independent);
  const match = equivalentOutput(draft, output.answer, output.equivalents);
  const help = () => {
    if (!helped) update(practiceResponse(records, journey.id, stage.id, 'hint'));
  };
  function finish(action: 'reviewed' | 'retry' | 'self') {
    update(
      practiceResponse(
        records,
        journey.id,
        stage.id,
        action,
        draft,
        Date.now(),
        compare && independent,
      ),
    );
    setFinished(
      action === 'retry'
        ? '已安排 10 分钟后重练。'
        : helped
          ? '借助后完成，10 分钟后再练。'
          : action === 'self'
            ? '已记录自评，明天再试一次。'
            : '独立写出了本课收录的表达，本轮完成。',
    );
    show(true);
  }
  return (
    <section className="card response-review">
      <div className="row spread wrap">
        <h2>再练一句 · {stage.title}</h2>
        <span className="tag">
          {index + 1} / {queue.length}
        </span>
      </div>
      <p>{stage.role}</p>
      <p className="english" lang="en">
        {output.prompt}
      </p>
      <Speak text={output.prompt} compact />
      <p>{output.zh}</p>
      {!finished ? (
        <>
          <label>
            试着回应
            <textarea
              lang="en"
              value={draft}
              maxLength={1500}
              spellCheck="false"
              autoComplete="off"
              rows={3}
              onChange={(e) => {
                setDraft(e.target.value);
                show(false);
              }}
            />
          </label>
          <VoiceInput
            onText={(text) => {
              setDraft(text.slice(0, 1500));
              show(false);
            }}
          />
          {!compare && (
            <div className="row wrap">
              <button
                type="button"
                className="button primary"
                disabled={!draft.trim()}
                onClick={() => {
                  if (match) finish('reviewed');
                  else {
                    // Keep the original submission eligible for self-assessment while
                    // treating edits, a reload or another attempt as assisted.
                    setIndependent(!helped);
                    help();
                    show(true);
                  }
                }}
              >
                核对这句回应
              </button>
              <SentenceFrame
                key={stage.id}
                sample={output.answer}
                draft={draft}
                onSupport={help}
                onUse={setDraft}
              />
            </div>
          )}
          {helped && (
            <p className="muted small-text">已经借助提示或看过参考，完成后会在 10 分钟后再练。</p>
          )}
        </>
      ) : (
        <p className="english" lang="en">
          {draft}
        </p>
      )}
      {compare && (
        <div className="answer-note">
          {finished ? (
            <p role="status">{finished}</p>
          ) : (
            <p>这句话与课内例句不同。先核对是否传达了上面的意思，也可以保留自己的说法。</p>
          )}
          <strong>一种自然说法</strong>
          <p className="english" lang="en">
            {output.answer}
          </p>
          <p>{output.why}</p>
          {item.attempt.outputText && (
            <p>
              上次的回应 · <span lang="en">{item.attempt.outputText}</span>
            </p>
          )}
          {!finished ? (
            <div className="row wrap">
              <button className="button primary" onClick={() => finish('self')}>
                符合目标，记录自评
              </button>
              <button className="button ghost" onClick={() => finish('retry')}>
                还不确定，稍后重练
              </button>
            </div>
          ) : (
            <button
              className="button primary"
              onClick={() => {
                setDraft('');
                show(false);
                setIndependent(false);
                setFinished('');
                setIndex(index + 1);
              }}
            >
              {index + 1 < queue.length ? '下一句' : '完成回应复习'} <ArrowRight size={16} />
            </button>
          )}
          <p className="small-text muted">不同表达可自主核对。系统不认证语义和发音。</p>
        </div>
      )}
    </section>
  );
}
