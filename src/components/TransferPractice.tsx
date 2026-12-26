import { useEffect, useRef } from 'react';
import type { StageAttempt } from '../journey-learning';
import type { JourneyStage } from '../journey-schema';
import prompts from '../transfer-tasks.json' with { type: 'json' };
import { Speak } from './Speech';
import { ArrowRight, Lightbulb, MapPin } from 'lucide-react';

const authored = new Map(Object.entries(prompts));
type Transfer = {
  place: string;
  role: string;
  intro: string;
  line: string;
  notes?: string;
  image?: string;
  task: string;
  hints: string[];
  check: string;
  model: string;
  why: string;
};
const transfers: Record<string, Transfer> = {
  'leave-home': {
    place: '街道 · 步行进站',
    intro: '这次，等你的人已经到了车站。',
    image: '走出家门，正在步行去车站',
    role: '车站等你的同事',
    line: 'Should I go ahead?',
    notes: 'go ahead 在这里指先走。wait for someone 表示等某个人。',
    task: '同事问要不要先走。请对方等你两分钟。',
    hints: [
      '既要请对方等你，也要说清要等多久。',
      '试着用 Could you wait… 开头。',
      'Could you wait for me for two minutes?',
    ],
    check: '你提出了等候请求，并说清了两分钟吗？',
    model: 'Could you wait for me for two minutes?',
    why: 'I’ll be there in two minutes. 说明了到达时间。再加一句 Could you wait for me?，对方就知道你希望他留下来。',
  },
};
export function transferFor(stage: JourneyStage): Transfer | undefined {
  const entry = authored.get(stage.id);
  if (!entry) return transfers[stage.id];
  return {
    ...entry,
    place: stage.title,
    role: stage.role,
    hints: [
      entry.hint,
      '试着用 ' + entry.model.split(' ').slice(0, 2).join(' ') + '… 开头。',
      entry.model,
    ],
  };
}

export function TransferPractice({
  task,
  progress,
  save,
}: {
  task: Transfer;
  progress: StageAttempt;
  save: (patch: Partial<StageAttempt>) => void;
}) {
  const active = progress.transferActive;
  const draft = progress.transfer ?? { text: '', hint: 0, checked: false };
  const card = useRef<HTMLElement>(null);
  useEffect(() => {
    if (active) {
      if (!card.current?.contains(document.activeElement) || draft.checked) {
        card.current?.focus({ preventScroll: true });
        card.current?.scrollIntoView({
          block: window.matchMedia('(max-width:760px)').matches ? 'start' : 'nearest',
          behavior: 'instant',
        });
      }
    }
  }, [active, draft.checked]);
  const update = (patch: Partial<typeof draft>) =>
    save({ transfer: { ...draft, ...patch }, transferActive: true });
  return (
    <section className="transfer-practice" ref={card} tabIndex={-1} aria-label="换个情境再练">
      <div className="transfer-caption">
        <MapPin size={16} />
        {task.place} · 选练
      </div>
      {active && task.image && (
        <div
          className="transfer-street"
          role="img"
          aria-label={task.image}
          style={{ backgroundImage: `url(${import.meta.env.BASE_URL}visuals/process-atlas.png)` }}
        />
      )}
      {!active ? (
        <>
          <h3>换个条件，还能说出来吗？</h3>
          <p>{task.intro}</p>
          <button className="button ghost" onClick={() => update({})}>
            {draft.checked ? '查看我的换境回应' : draft.text ? '继续换境练习' : '换个情境再练'}
            <ArrowRight size={16} />
          </button>
        </>
      ) : (
        <>
          <h3>{task.role}</h3>
          <p>{task.intro}</p>
          <p lang="en" className="transfer-line">
            {task.line}
          </p>
          {task.notes ? <p>{task.notes}</p> : <Speak text={task.line} compact />}
          <label htmlFor="transfer-input">{task.task}</label>
          <textarea
            id="transfer-input"
            maxLength={500}
            placeholder="先写一句自己的英语…"
            value={draft.text}
            onChange={(e) =>
              update({ text: e.target.value, checked: false, hint: draft.checked ? 3 : draft.hint })
            }
          />
          {!draft.checked && (
            <div className="transfer-controls">
              <button
                className="text-button"
                onClick={() => update({ hint: draft.hint + 1 })}
                disabled={draft.hint === 3}
              >
                <Lightbulb size={16} />
                {['给我一点提示', '看看句首', '查看完整示范', '已展开示范'][draft.hint]}
              </button>
              <button
                className="button ghost"
                onClick={() => update({ checked: true })}
                disabled={!draft.text.trim()}
              >
                对照我的回应
              </button>
            </div>
          )}
          {draft.hint > 0 && !draft.checked && (
            <p className="note" role="status">
              {task.hints[draft.hint - 1]}
            </p>
          )}
          {draft.checked && (
            <div role="status" className="transfer-feedback">
              <strong>{task.check}</strong>
              <p lang="en">{task.model}</p>
              {!task.notes && <Speak text={task.model} compact />}
              <p>{task.why}</p>
              <small>
                {draft.hint ? '借助提示' : '未展开提示'} · 自主核对，未自动判分。修改后可再次对照。
              </small>
            </div>
          )}
          <button className="text-button" onClick={() => save({ transferActive: false })}>
            收起并保留回应
          </button>
        </>
      )}
    </section>
  );
}
