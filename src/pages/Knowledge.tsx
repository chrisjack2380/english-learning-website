import { useEffect, useMemo, useRef, useState } from 'react';
import {
  goalLabels,
  knowledgeEntries,
  knowledgeRoute,
  coreKnowledgeEntries,
  knowledgeSources,
  relatedKnowledge,
  type LearningGoal,
} from '../knowledge';
import { dueWordIds, knowledgePlan, recordKnowledge } from '../knowledge-learning';
import { knowledgeToScene } from '../knowledge-application';
import { isStageUnlocked } from '../journey-learning';
import { useTeaching } from '../components/TeachingContext';
import { optionOrder } from '../option-order';
import { contrastsFor } from '../recall';
import { glossaryCount } from '../dictionary';
import { LearningText, useKnowledge } from '../components/KnowledgeContext';
import { Speak } from '../components/Speech';
import type { CommunicationScene } from '../scene-schema';
import { dayKey } from '../learning';
import './knowledge.css';
export function KnowledgePage({
  onOpen,
  advanced = false,
  onJourney,
  onBasic,
  onBooks,
}: {
  onBooks: () => void;
  onOpen: (s: CommunicationScene) => void;
  advanced?: boolean;
  onJourney: (id: string, stageId?: string) => void;
  onBasic: (id: string, focusTerm?: string) => void;
}) {
  const { state, update, open } = useKnowledge();
  const { records } = useTeaching();
  const plan = knowledgePlan(state, advanced);
  const [selected, setSelected] = useState(plan.next?.id || 'allocate');
  const [search, setSearch] = useState('');
  const [savedOnly, setSavedOnly] = useState(false);
  const [answer, setAnswer] = useState('');
  const [feedback, setFeedback] = useState('');
  const [quiz, setQuiz] = useState(false);
  const [round, setRound] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const moveFocus = useRef(false);
  const [privateText, setPrivateText] = useState('');
  const [uploadStatus, setUploadStatus] = useState('');
  const related = useMemo(() => (privateText ? relatedKnowledge(privateText) : []), [privateText]);
  const e = knowledgeEntries.find((e) => e.id === selected)!;
  const route = knowledgeRoute(e);
  const journey = route.kind === 'journey' ? route.journey : undefined;
  const target = journey?.stages.findIndex((stage) => stage.id === e.stageId) ?? -1;
  const stages = journey ? records[journey.id]?.stages || {} : {};
  const blocked = journey && !isStageUnlocked(journey, stages, target);
  const nextStage = blocked
    ? journey.stages.find((stage) => !stages[stage.id]?.completed)
    : undefined;
  const peers = contrastsFor(e.term, round);
  const options = round
    ? optionOrder([e.zh, ...peers.map((p) => p.meaning)], e.id, 'self-test-' + round)
    : e.question.options;
  const personalWords = savedOnly
    ? (state.words || []).filter((w) =>
        (w.term + ' ' + w.zh).toLowerCase().includes(search.trim().toLowerCase()),
      )
    : [];
  const filtered = knowledgeEntries.filter(
    (e) =>
      (!savedOnly || state.records[e.id]?.saved || state.records[e.id]?.introducedAt) &&
      `${e.term} ${e.zh} ${e.tags.join(' ')}`.toLowerCase().includes(search.trim().toLowerCase()),
  );
  useEffect(() => {
    if (moveFocus.current) {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView({ block: 'start' });
      moveFocus.current = false;
    }
  }, [selected, quiz]);
  function changeMode(testing: boolean) {
    moveFocus.current = true;
    setQuiz(testing);
    setAnswer('');
    setFeedback('');
  }
  function choose(id: string) {
    if (id === selected && !quiz) {
      heading.current?.focus();
      return;
    }
    setSelected(id);
    setRound(0);
    changeMode(false);
  }
  return (
    <>
      <div className="section-heading">
        <div>
          <p className="eyebrow">KNOWLEDGE → UNDERSTANDING → COMMUNICATION</p>
          <h1>让知识，真正用得出来。</h1>
          <p className="muted">先理解含义、搭配与边界，再把它用于有目的的交流。</p>
        </div>
        <span className="tag">{knowledgeEntries.length} 个原创词语与知识单元</span>
      </div>
      {!quiz && (
        <>
          <section className="card knowledge-goal">
            <label>
              我的学习目标
              <select
                aria-label="我的学习目标"
                value={state.goal}
                onChange={(ev) => {
                  const goal = ev.target.value as LearningGoal;
                  update({ ...state, goal });
                  const next = knowledgePlan({ ...state, goal }, advanced).next;
                  if (next) choose(next.id);
                }}
              >
                {Object.entries(goalLabels).map(([id, label]) => (
                  <option value={id} key={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <div>
              <strong>{goalLabels[state.goal]} · 今日路线</strong>
              <p>
                已理解{' '}
                {
                  coreKnowledgeEntries.filter(
                    (e) => e.goals.includes(state.goal) && state.records[e.id]?.understood,
                  ).length
                }{' '}
                个 · {plan.due.length} 个到期应用练习
              </p>
              <div className="row wrap">
                {plan.upcoming.map((e) => (
                  <button className="text-button" key={e.id} onClick={() => choose(e.id)}>
                    {e.term} → 应用
                  </button>
                ))}
              </div>
            </div>
          </section>
          <section className="card word-bank-summary">
            <h2>我的词库与复习</h2>
            <p>
              今天新发现{' '}
              {
                Object.values(state.records).filter(
                  (r) => r.introducedAt && dayKey(r.introducedAt) === dayKey(),
                ).length
              }{' '}
              个 · 已收藏 {Object.values(state.records).filter((r) => r.saved).length} 个 · 独立回忆{' '}
              {Object.values(state.records).filter((r) => r.recalls).length} 个 · 看选项答对{' '}
              {Object.values(state.records).filter((r) => r.selections).length} 个 · 到期{' '}
              {dueWordIds(state).length} 个
            </p>
            <p className="muted small-text">
              同一个词可有多种练习记录。新练习区分独立填写与选项辨认，旧记录保留原分类。答错或借助后
              10 分钟内再练，独立回忆按 1 / 3 / 7 / 14 天复习。
            </p>
          </section>
        </>
      )}
      <div className={quiz ? 'knowledge-quiz' : 'knowledge-layout'}>
        {!quiz && (
          <aside className="card knowledge-index">
            <label>
              搜索知识
              <input
                type="search"
                value={search}
                onChange={(ev) => setSearch(ev.target.value)}
                placeholder="allocate、语法、商务…"
              />
            </label>
            {/[a-z]/i.test(search) && (
              <button
                type="button"
                className="text-button dictionary-search"
                onClick={(ev) => open(ev.currentTarget, search.trim(), search.trim())}
              >
                查词典 · {search.trim()}
              </button>
            )}
            <label className="check-field">
              <input
                type="checkbox"
                checked={savedOnly}
                onChange={(ev) => setSavedOnly(ev.target.checked)}
              />
              只看个人词库
            </label>
            <button className="text-button" onClick={() => heading.current?.focus()}>
              跳到当前词条
            </button>
            <nav aria-label="知识单元">
              {filtered.map((unit) => (
                <button
                  className={unit.id === selected ? 'selected' : ''}
                  aria-current={unit.id === selected ? 'true' : undefined}
                  key={unit.id}
                  onClick={() => choose(unit.id)}
                >
                  <strong>{unit.term}</strong>
                  <small>
                    {unit.zh} · {unit.level}
                    {state.records[unit.id]?.recalls
                      ? ' · 已独立回忆'
                      : state.records[unit.id]?.recognitions || state.records[unit.id]?.selections
                        ? ' · 已辨认'
                        : state.records[unit.id]?.understood
                          ? ' · 已理解'
                          : state.records[unit.id]?.introducedAt
                            ? ' · 已发现'
                            : ''}
                  </small>
                </button>
              ))}
            </nav>
            {personalWords.map((w) => (
              <button
                className="personal-word"
                key={w.term}
                onClick={(ev) => open(ev.currentTarget, w.term, w.context)}
              >
                <strong>{w.term}</strong>
                <small>{w.zh || '待补中文笔记'} · 我的摘词</small>
              </button>
            ))}
            {!filtered.length && !personalWords.length && (
              <p>没有匹配的单元，可调整搜索或加入词库。</p>
            )}
          </aside>
        )}
        <section className="card knowledge-unit">
          <p className="eyebrow">
            {quiz ? '自测 · 回到例句' : e.tags.join(' · ')} · {e.level}
          </p>
          <h2 ref={heading} tabIndex={-1} lang="en">
            {e.term}
          </h2>
          {!quiz ? (
            <>
              <p className="english">{e.zh}</p>
              <p>{e.en}</p>
              {e.ipa && <p className="muted">{e.ipa}</p>}
              <Speak text={e.term} />
              <button className="button primary" onClick={() => changeMode(true)}>
                开始自测
              </button>
              <h3>搭配与场景含义</h3>
              {e.collocations.map((c) => (
                <p key={c}>
                  <LearningText text={c} zh={e.usage} />
                </p>
              ))}
              <p>{e.usage}</p>
              <p className="note">{e.contrast}</p>
              <h3>放进真实表达</h3>
              <p className="english">
                <LearningText text={e.example} zh={e.translation} />
              </p>
              <p>{e.translation}</p>
              <Speak text={e.example} />
              <button
                className="text-button"
                onClick={() =>
                  update(
                    recordKnowledge(state, e.id, state.records[e.id]?.saved ? 'remove' : 'save'),
                  )
                }
              >
                {state.records[e.id]?.saved ? '移出个人词库' : '加入个人词库'}
              </button>
            </>
          ) : (
            <>
              {e.example !== e.term && (
                <p className="english" lang="en">
                  {e.example}
                </p>
              )}
              <Speak text={e.example} />
              <form
                className="knowledge-check"
                onSubmit={(ev) => {
                  ev.preventDefault();
                  if (!answer || feedback) return;
                  if (answer === e.question.answer) {
                    update(recordKnowledge(state, e.id, 'understand'));
                    setFeedback(`答对了。已记录含义理解。${e.question.why}`);
                  } else {
                    const near = peers.find((p) => p.meaning === answer);
                    update(recordKnowledge(state, e.id, 'miss', near?.term));
                    setFeedback(
                      `这里指“${e.zh}”。${near ? '你选的“' + answer + '”更接近 ' + near.term + '。' : ''}${e.question.why} 已安排 10 分钟内再练。`,
                    );
                  }
                }}
              >
                <fieldset disabled={!!feedback}>
                  <legend>{e.question.prompt}</legend>
                  {options.map((option) => (
                    <label
                      className={`knowledge-option${feedback && option === e.zh ? ' correct' : ''}`}
                      key={option}
                    >
                      <input
                        type="radio"
                        name="knowledge-answer"
                        checked={answer === option}
                        onChange={() => setAnswer(option)}
                      />
                      {option}
                      {feedback && option === e.zh && <strong>正确</strong>}
                    </label>
                  ))}
                </fieldset>
                {!feedback && (
                  <button className="button primary" disabled={!answer}>
                    检查理解
                  </button>
                )}
                <button
                  type="button"
                  className="text-button"
                  onClick={() => {
                    setRound(round + 1);
                    changeMode(false);
                  }}
                >
                  返回查阅
                </button>
              </form>
              {feedback && (
                <p className="note" role="status">
                  {feedback}
                </p>
              )}
            </>
          )}
          {(!quiz || feedback) && (
            <>
              {journey && (
                <p className="small-text">
                  {journey.title} · {journey.stages[target].title}
                  {nextStage && (
                    <>
                      <br />
                      完成前面的阶段后即可进入。下一步是「{nextStage.title}」。
                    </>
                  )}
                </p>
              )}
              <div className="row wrap">
                <button
                  className="button primary"
                  onClick={() =>
                    route.kind === 'journey'
                      ? onJourney(route.journey.id, nextStage?.id ?? route.stageId)
                      : route.kind === 'basic'
                        ? onBasic(route.sceneId, route.focusTerm)
                        : onOpen(knowledgeToScene(route.knowledgeId, advanced))
                  }
                >
                  {nextStage ? `先学 · ${nextStage.title}` : `把 ${e.term} 用到场景里`}
                </button>
                {state.records[e.id]?.practices > 0 && (
                  <button
                    className="text-button"
                    onClick={() => update(recordKnowledge(state, e.id, 'again'))}
                  >
                    这个知识仍需巩固
                  </button>
                )}
              </div>
              <p className="small-text muted">
                理解题不代表掌握。独立回忆与应用后安排 1/3/7/14
                天复习。IELTS/TOEFL/六级为原创选编方向，并非完整官方词表或考试分数预测。
              </p>
              {state.records[e.id]?.lastOutput && (
                <details>
                  <summary>上次应用输出</summary>
                  <p>{state.records[e.id].lastOutput}</p>
                </details>
              )}
            </>
          )}
        </section>
      </div>
      {!quiz && (
        <>
          <section className="card private-reading">
            <h2>从我的资料发现知识</h2>
            <button className="button ghost" onClick={onBooks}>
              进入书本课程 · 导入 PDF 或扫描图
            </button>
            <p>
              粘贴或导入个人 TXT/Markdown
              笔记（最多200KB），仅在当前页面内存处理；不自动保存、上传模型或进入GitHub。下方用于快速查找课内词条。扫描书和长文可以进入书本课程，校对后按原文练习。
            </p>
            <label>
              私人学习资料
              <textarea
                value={privateText}
                maxLength={200000}
                onChange={(e) => setPrivateText(e.target.value)}
              />
            </label>
            <label>
              导入个人文本
              <input
                type="file"
                accept=".txt,.md,text/plain,text/markdown"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  if (f.size > 200000) {
                    setUploadStatus('文件过大，请使用200KB以内文本。');
                    return;
                  }
                  setPrivateText(await f.text());
                  setUploadStatus('已在本页读取，原文不会自动保存。');
                  e.target.value = '';
                }}
              />
            </label>
            <button
              className="text-button"
              onClick={() => {
                setPrivateText('');
                setUploadStatus('私人资料已清除。');
              }}
            >
              清除私人资料
            </button>
            {uploadStatus && <p role="status">{uploadStatus}</p>}
            {privateText.trim() && (
              <div className="reading-preview">
                <h3>点词阅读</h3>
                <p className="muted small-text">
                  下方显示前 1,200 个字符。点词可查看常用义，长文可从书本课程分段阅读。
                </p>
                <p lang="en">
                  <LearningText text={privateText.slice(0, 1200)} />
                </p>
              </div>
            )}
            <div className="row wrap">
              {related.map((e) => (
                <button className="button ghost" key={e.id} onClick={() => choose(e.id)}>
                  学习 {e.term}
                </button>
              ))}
            </div>
            {privateText && !related.length && (
              <p>当前审核库没有匹配，请用即时词典探索其他词；不会伪造教材分析。</p>
            )}
          </section>
          <section className="card knowledge-sources">
            <h2>来源与版权</h2>
            <p>
              当前共 {knowledgeEntries.length} 个原创词语与知识单元，含{' '}
              {coreKnowledgeEntries.length} 个核心单元，另有 {glossaryCount} 条中文常用释义和 1154
              个授权英文词典词条。官方资源链接供学习参考；本站课程为原创选编，非
              Cambridge/IELTS/TOEFL 官方授权教材，不转载受保护的书籍、真题或官方释义。
            </p>
            {knowledgeSources.map((s) => (
              <div key={s.id}>
                <strong>
                  {s.url ? (
                    <a href={s.url} target="_blank" rel="noreferrer">
                      {s.name}
                    </a>
                  ) : (
                    s.name
                  )}
                </strong>
                <p className="small-text muted">{s.rights}</p>
              </div>
            ))}
            <a
              href={`${import.meta.env.BASE_URL}dictionary/WORDNET-LICENSE.txt`}
              target="_blank"
              rel="noreferrer"
            >
              WordNet 补充英文释义许可（保留版权与免责声明）
            </a>
          </section>
        </>
      )}
    </>
  );
}
