import {
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
} from 'react';
import { RetryBoundary, retryableImport } from './RetryBoundary';
import { TransferPractice, transferFor } from './TransferPractice';
import { optionOrder, questionKey } from '../option-order';

import { RecallTask } from './RecallTask';
import { SentenceFrame } from './SentenceFrame';
import { contrastsFor, initials, matchingContrast, orderedChoices, recallRound } from '../recall';
import { stageRecallTerms } from '../context-practice';
import { stageViews } from '../stage-visuals';
import { ArrowRight, ChevronLeft, Pause, Play, RotateCcw } from 'lucide-react';
import type { LearningJourney } from '../journey-schema';
import { teachingSteps } from '../journey-schema';
import {
  equivalentOutput,
  isStageUnlocked,
  stageAttempt,
  restartStage,
  patchStage,
  guidedFirstScore,
  type StageProgress,
} from '../journey-learning';
import { lookupKnowledge, wordId, type KnowledgeEntry } from '../knowledge';
import { recordKnowledge } from '../knowledge-learning';
import { LearningText, useKnowledge } from './KnowledgeContext';
import { useTeaching } from './TeachingContext';
import { Speak, VoiceInput } from './Speech';
import { AutoDialogue } from './AutoDialogue';
import type { OutputEvidence } from './CommunicationPlayer';
const loadOffice = retryableImport('components/OfficeWorld', () => import('./OfficeWorld'));
function LazyOffice({
  attempt,
  ...props
}: ComponentProps<typeof import('./OfficeWorld').default> & { attempt: number }) {
  const Scene = useMemo(() => lazy(loadOffice), [attempt]);
  return (
    <Suspense fallback={<p role="status">正在准备三维办公室…</p>}>
      <Scene {...props} />
    </Suspense>
  );
}
const voicePreference = 'little-by-little:auto-speech';
function readVoicePreference() {
  try {
    return localStorage.getItem(voicePreference) !== 'off';
  } catch {
    return true;
  }
}
export function JourneyWorld({
  image,
  place,
  children,
  priority = false,
  stageId,
  viewOverride,
}: {
  viewOverride?: number;
  stageId?: string;
  image: number;
  place: string;
  children?: React.ReactNode;
  priority?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [paused, setPaused] = useState(false);
  const [viewIndex, setViewIndex] = useState(0);
  useEffect(() => {
    setViewIndex(0);
    setLoaded(false);
    setFailed(false);
  }, [stageId]);
  const views = stageId ? stageViews[stageId] : undefined;
  const view = views?.[viewOverride ?? viewIndex];
  const tile = view?.tile ?? image;
  return (
    <div
      className={`journey-world focus-${view?.focus || 'center'} ${paused ? 'still' : ''} ${failed ? 'image-fallback' : ''}`}
    >
      {!failed && (
        <img
          key={`${stageId}-${viewOverride ?? viewIndex}`}
          src={`${import.meta.env.BASE_URL}visuals/${view?.atlas === 'process' ? 'process' : 'life'}-atlas.png`}
          alt={`${view?.name || place} · 原创合成环境图片`}
          loading={priority ? 'eager' : 'lazy'}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          style={{ left: `-${(tile % 3) * 100}%`, top: `-${Math.floor(tile / 3) * 100}%` }}
        />
      )}
      <span className="journey-place">{view?.name || place}</span>
      {view && (
        <div className={`scene-activity motion-${view.motion}`} aria-label="环境动态">
          <span className="scene-actor" aria-hidden="true">
            <i />
            <b />
          </span>
          <span className="scene-state" lang="en">
            {view.state}
          </span>
        </div>
      )}
      {viewOverride === undefined && views && views.length > 1 && (
        <div className="scene-view-switch" aria-label="当前阶段的环境">
          <button
            type="button"
            className="tag"
            onClick={() => {
              setViewIndex((viewIndex + 1) % views.length);
              setLoaded(false);
            }}
          >
            切换环境：{views[(viewIndex + 1) % views.length].name}
          </button>
        </div>
      )}
      {!failed && !loaded && (
        <p className="image-loading-note" role="status">
          正在加载场景图片…
        </p>
      )}
      <button
        className="world-pause icon-button"
        type="button"
        aria-label={paused ? '恢复场景动效' : '暂停场景动效'}
        onClick={() => setPaused(!paused)}
      >
        {paused ? <Play size={16} /> : <Pause size={16} />}
      </button>
      {failed && (
        <p className="image-fallback-note">
          {children ? '环境图片暂未加载；可继续点击下面的英语元素学习。' : '暂时没有场景图'}
        </p>
      )}
      {children}
    </div>
  );
}
export function JourneyPlayer({
  journey,
  onExit,
  onFinish,
  persist = true,
  onAdvanced,
  hideTopicDuringPractice = false,
  office3d = false,
  initialStageId,
}: {
  initialStageId?: string;
  journey: LearningJourney;
  onExit: () => void;
  onFinish?: (correct: number, mistakes: number, outputs: OutputEvidence[]) => void;
  office3d?: boolean;
  persist?: boolean;
  onAdvanced?: () => void;
  hideTopicDuringPractice?: boolean;
}) {
  const t = useTeaching(),
    k = useKnowledge();
  const saved = persist ? t.records[journey.id] : undefined;
  const [index, setIndex] = useState(() => {
    const requested = journey.stages.findIndex((s) => s.id === initialStageId);
    const stages = saved?.stages || {};
    if (isStageUnlocked(journey, stages, requested)) return requested;
    const current = Math.min(saved?.stage || 0, journey.stages.length - 1);
    const last = stageAttempt(stages[journey.stages[current].id]);
    const unfinished = journey.stages.findIndex((s) => !stages[s.id]?.completed);
    return last.completed && !(last.transferActive && !last.transfer?.checked) && unfinished >= 0
      ? unfinished
      : current;
  });
  const [local, setLocal] = useState<Record<string, StageProgress>>(() => saved?.stages || {});
  const stage = journey.stages[index];
  const clozeUnit = lookupKnowledge(stage.cloze.choices ? stage.words[0][0] : stage.cloze.answer);
  const clozeRecord = clozeUnit && k.state.records[clozeUnit.id];
  const clozeRound = recallRound(clozeRecord);
  const clozePeers =
    stage.cloze.choices?.map((term) => ({ term, meaning: '' })) ??
    contrastsFor(stage.cloze.answer, clozeRound, clozeRecord?.confusedWith);
  const p = stageAttempt(local[stage.id]);
  const orderKey = questionKey(journey.id, stage.id);
  const [selected, setSelected] = useState('');
  const [choice, setChoice] = useState('');
  const [message, setMessage] = useState('');
  const [input, setInput] = useState(p.outputText || '');
  const [selfChecked, setSelfChecked] = useState(false);
  const [feedbackShown, setFeedbackShown] = useState(false);
  const [clozeHelp, setClozeHelp] = useState<'initial' | 'choices'>();
  const [typed, setTyped] = useState(Boolean(p.outputText && p.phase === 5));
  const [audio, setAudio] = useState(readVoicePreference);
  const [outputHint, setOutputHint] = useState(0);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const lesson = useRef<HTMLDivElement>(null);
  const environment = useRef<HTMLElement>(null);
  const [sceneOpen, setSceneOpen] = useState(false);
  const [routeOpen, setRouteOpen] = useState(false);
  const transfer = transferFor(stage);
  const isTransfer = Boolean(transfer && p.phase === 6 && p.transferActive);
  const reviewedCount = stage.words.filter(([term]) => p.seen.includes(term)).length;
  const dialoguePart = p.phase === 6 ? 'reply' : 'intro';
  function toggleAudio() {
    setAudio(!audio);
    try {
      localStorage.setItem(voicePreference, audio ? 'off' : 'on');
    } catch {
      /* preference stays in memory */
    }
  }
  const items = stageRecallTerms(stage);
  const nextTerm = items.find((term) => !p.recognized.includes(term));
  function contextualUnit(term: string): KnowledgeEntry | undefined {
    const known = lookupKnowledge(term);
    if (known) return known;
    const word = stage.words.find((w) => w[0] === term),
      expression = stage.expressions.find((e) => e[0] === term);
    if (!word && !expression) return;
    const zh = word?.[1] || expression![1];
    return {
      id: wordId(term),
      term,
      zh,
      en: word?.[2] || 'A contextual expression; check the stated purpose against the scene.',
      example: word?.[3] || term,
      translation: word?.[4] || zh,
      collocations: word?.[5].split(';') || stage.words.slice(0, 2).map((w) => w[0]),
      aliases: [],
      kind: 'phrase',
      level: 'B2',
      tags: ['当前模板'],
      goals: ['work'],
      ipa: '',
      usage: expression?.[2] || zh,
      contrast: '当前场景参考表达，生成内容需核对；不自动加入系统知识库。',
      scene: journey.id,
      domain: 'daily',
      source: 'original',
      question: {
        prompt: '这句表达的用途是什么？',
        options: [zh, ...contrastsFor(term).map((peer) => peer.meaning)],
        answer: zh,
        why: expression?.[2] || word![4],
      },
    };
  }
  const unit = contextualUnit(nextTerm || items[0]);
  const inspected = contextualUnit(selected);
  const testing = p.phase >= 2 && p.phase <= 5;
  const helped =
    !!(nextTerm && p.hinted?.includes(nextTerm)) ||
    !!(unit && k.state.records[unit.id]?.pendingHint);
  function helpRecall() {
    if (nextTerm && !p.hinted?.includes(nextTerm))
      commit({ hinted: [...(p.hinted || []), nextTerm] });
  }
  function markCheck(kind: 'listening' | 'vocabulary') {
    commit({
      firstChecks: {
        vocabulary: p.mistakes === 0,
        listening: p.mistakes === 0,
        output: p.mistakes === 0,
        ...p.firstChecks,
        [kind]: false,
      },
    });
  }
  function toggleReference() {
    if (!sceneOpen) {
      if (p.phase === 2) helpRecall();
      if (p.phase === 3) markCheck('listening');
      if (p.phase === 4) markCheck('vocabulary');
      if (p.phase === 5) commit({ outputHinted: true });
    }
    setSceneOpen(!sceneOpen);
    setSelected('');
  }
  function commit(patch: Partial<StageProgress>, atIndex = index, restart = false) {
    const sid = journey.stages[atIndex].id;
    const next = {
      ...local,
      [sid]: restart ? restartStage(local[sid]) : patchStage(local[sid], patch),
    };
    setLocal(next);
    if (persist)
      t.update({ ...t.records, [journey.id]: { stage: atIndex, stages: next, at: Date.now() } });
  }
  function advance(phase: number) {
    commit({ phase });
    setChoice('');
    setMessage('');
    setInput('');
    setSelected('');
    setSelfChecked(false);
    setFeedbackShown(false);
  }
  function selectStage(nextIndex: number) {
    if (!isStageUnlocked(journey, local, nextIndex)) return;
    const target = stageAttempt(local[journey.stages[nextIndex].id]);
    setIndex(nextIndex);
    setInput(target?.outputText || '');
    setTyped(Boolean(target?.phase === 5 && target.outputText));
    setSelected('');
    setMessage('');
    setChoice('');
    setSelfChecked(false);
    setFeedbackShown(false);
    if (isTransfer && !p.transfer?.checked && nextIndex !== index) {
      // Explicitly moving on keeps the draft without hijacking tomorrow's recommendation.
      const next = {
        ...local,
        [stage.id]: patchStage(local[stage.id], { transferActive: false }),
        [journey.stages[nextIndex].id]: patchStage(local[journey.stages[nextIndex].id], {}),
      };
      setLocal(next);
      if (persist)
        t.update({
          ...t.records,
          [journey.id]: { stage: nextIndex, stages: next, at: Date.now() },
        });
    } else commit({}, nextIndex);
  }
  function discover(term: string) {
    setSelected(term);
    if (
      p.phase === 2 &&
      nextTerm &&
      !p.hinted?.includes(nextTerm) &&
      (term === nextTerm ||
        contextualUnit(term)?.example.toLowerCase().includes(nextTerm.toLowerCase()))
    ) {
      commit({ hinted: [...(p.hinted || []), nextTerm] });
    } else if (!p.seen.includes(term)) {
      commit({ seen: [...p.seen, term] });
      const e = lookupKnowledge(term);
      if (e) k.update(recordKnowledge(k.state, e.id, 'discover'));
    }
  }
  function wrong(text: string, id?: string, attempt = '') {
    const group = p.phase === 3 ? 'listening' : p.phase === 5 ? 'output' : 'vocabulary';
    commit({
      mistakes: p.mistakes + 1,
      ...(p.phase === 2 && nextTerm && !p.hinted?.includes(nextTerm)
        ? { hinted: [...(p.hinted || []), nextTerm] }
        : {}),
      firstChecks: {
        ...(p.firstChecks || {
          vocabulary: p.mistakes === 0,
          listening: p.mistakes === 0,
          output: p.mistakes === 0,
        }),
        [group]: false,
      },
    });
    setMessage(text);
    if (id) k.update(recordKnowledge(k.state, id, 'miss', attempt));
  }
  useLayoutEffect(() => {
    setSceneOpen(false);
    setClozeHelp(undefined);
    setRouteOpen(false);
    setSelected('');
    setOutputHint(0);
    setOptionsOpen(false);
    setSelfChecked(false);
    setFeedbackShown(false);
  }, [index, p.phase]);
  useEffect(() => {
    if (isTransfer) return;
    const target = p.phase === 0 ? environment.current : lesson.current;
    // A resumed exercise can paint and receive focus before this effect runs.
    // Preserve active input and let the browser keep the caret in view.
    const active = document.activeElement;
    if (active?.matches('input, textarea, select') && target?.contains(active)) return;
    const heading = target?.querySelector('h2');
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
    if (target && window.matchMedia('(max-width: 760px)').matches && p.phase !== 0) {
      target.scrollIntoView({ block: 'start', behavior: 'instant' });
    } else if (p.phase === 0) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    } else if (
      target &&
      (target.getBoundingClientRect().top < 0 ||
        target.getBoundingClientRect().top > window.innerHeight * 0.6)
    ) {
      target.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }, [index, p.phase, nextTerm, isTransfer]);
  useLayoutEffect(() => {
    setSelected('');
    setSceneOpen(false);
  }, [nextTerm]);
  function changeResponse(text: string) {
    const draft = text.slice(0, 1500);
    setInput(draft);
    setSelfChecked(false);
    setFeedbackShown(false);
    setChoice('');
    setMessage('');
    commit({ outputText: draft, ...(feedbackShown ? { outputHinted: true } : {}) });
  }
  function revealOutputHint() {
    setOutputHint((v) => Math.min(3, v + 1));
    if (!p.outputHinted) commit({ outputHinted: true });
  }
  function finishOutput(answer: string, mode: StageProgress['outputMode'] = 'supported') {
    const finalChecks = {
      ...(p.firstChecks || {
        vocabulary: p.mistakes === 0,
        listening: p.mistakes === 0,
        output: p.mistakes === 0,
      }),
      ...(mode !== 'reviewed' || p.outputHinted ? { output: false } : {}),
    };
    commit({
      phase: 6,
      output: true,
      completed: true,
      outputText: answer,
      outputMode: mode,
      firstChecks: finalChecks,
    });

    setMessage('');
    if (index === journey.stages.length - 1 && !local[stage.id]?.completed) {
      const mistakes = Object.values(local).reduce((n, s) => n + s.mistakes, 0);
      onFinish?.(
        guidedFirstScore(
          Object.values({ ...local, [stage.id]: { ...p, firstChecks: finalChecks } }),
        ),
        mistakes,
        [
          {
            role: stage.role,
            prompt: stage.output.prompt,
            text: answer,
            revised: true,
            guided: true,
          },
          {
            role: '学习者 · 跟读自评',
            prompt: '模仿参考表达',
            text: stage.expressions[0][0],
            revised: true,
            guided: true,
          },
        ],
      );
    }
  }
  const wordButtons = (
    <div className="world-word-elements">
      {stage.words.map(([term]) => (
        <button
          key={term}
          onClick={() => discover(term)}
          aria-pressed={selected === term}
          className={p.seen.includes(term) ? 'discovered' : ''}
        >
          {p.seen.includes(term) ? '✓ ' : '+ '}
          {term}
        </button>
      ))}
    </div>
  );
  return (
    <section
      className={`journey-player phase-${p.phase}${sceneOpen ? ' scene-open' : ''}${isTransfer ? ' transferring' : ''}`}
    >
      <div className="row spread wrap">
        <button className="text-button back" onClick={onExit}>
          <ChevronLeft size={17} />
          返回学习空间
        </button>
        <button className="text-button" aria-pressed={audio} onClick={toggleAudio}>
          {audio ? '自动语音：开' : '自动语音：关'}
        </button>
        {onAdvanced && (
          <button className="text-button" onClick={onAdvanced}>
            高级自由表达
          </button>
        )}
      </div>
      <div className="section-heading">
        <div>
          <p className="eyebrow">LIFE → LANGUAGE · {journey.level}</p>
          {hideTopicDuringPractice && testing ? (
            <h1>知识应用练习</h1>
          ) : (
            <>
              <h1>{journey.title}</h1>
              <p className="muted">{journey.goal}</p>
            </>
          )}
        </div>
        <span className="tag">
          阶段 {index + 1} / {journey.stages.length}
        </span>
      </div>
      <button
        className="text-button route-toggle"
        aria-controls="stage-road"
        aria-expanded={routeOpen}
        onClick={() => setRouteOpen(!routeOpen)}
      >
        {stage.title} · {routeOpen ? '收起路线' : '查看路线'}
      </button>
      <div
        id="stage-road"
        className={'journey-stage-road' + (routeOpen ? ' expanded' : '')}
        aria-label="生活过程阶段"
      >
        {journey.stages.map((s, i) => (
          <button
            key={s.id}
            aria-current={index === i ? 'step' : undefined}
            disabled={!isStageUnlocked(journey, local, i)}
            onClick={() => selectStage(i)}
          >
            <span>{local[s.id]?.completed ? '✓' : i + 1}</span>
            {s.title}
          </button>
        ))}
      </div>
      <ol className="teaching-road" aria-label="教学步骤">
        {teachingSteps.map((s, i) => (
          <li
            key={s}
            aria-current={i === p.phase ? 'step' : undefined}
            className={i === p.phase ? 'current' : i < p.phase ? 'done' : ''}
          >
            {i + 1} · {s}
          </li>
        ))}
      </ol>
      <div className="journey-layout">
        <aside className="journey-environment" ref={environment}>
          {p.phase === 0 ? (
            <div className="observation-intro">
              <span className="eyebrow">{stage.title} · 观察与发现</span>
              <h2>先观察，再认识这里的英语。</h2>
              <p>点开 {stage.words.length} 个标签，看看它们在这里的意思。</p>
            </div>
          ) : (
            <button
              className={'text-button scene-toggle' + (testing ? ' reference-toggle' : '')}
              aria-expanded={sceneOpen}
              aria-controls="review-scene"
              onClick={toggleReference}
            >
              {sceneOpen ? '收起场景' : testing ? '回看场景与词卡（计为提示）' : '回看场景与词卡'}
            </button>
          )}
          <div className="scene-content" id="review-scene">
            {testing && !sceneOpen ? (
              <div className="practice-atmosphere">
                <JourneyWorld image={stage.image} place={stage.title} priority />
                <p className="small-text muted">标签已收起。先想想刚才的人物和动作。</p>
              </div>
            ) : office3d ? (
              <RetryBoundary
                onExit={onExit}
                label="三维办公室"
                fallback={<div className="text-office">{wordButtons}</div>}
              >
                {(attempt) => (
                  <LazyOffice
                    attempt={attempt}
                    onSelect={discover}
                    seen={p.seen}
                    terms={stage.words.map((w) => w[0])}
                  />
                )}
              </RetryBoundary>
            ) : (
              <JourneyWorld
                image={stage.image}
                place={stage.place}
                priority
                stageId={stage.id}
                viewOverride={isTransfer ? (stageViews[stage.id]?.[1] ? 1 : 0) : undefined}
              >
                {!isTransfer && wordButtons}
              </JourneyWorld>
            )}
          </div>
          {!isTransfer && p.phase !== 3 && (!testing || sceneOpen) && (
            <AutoDialogue
              key={`${stage.id}-${dialoguePart}`}
              text={p.phase === 6 ? stage.output.reply : stage.intro}
              zh={p.phase === 6 ? stage.output.replyZh : stage.introZh}
              role={stage.role}
              auto={audio && [0, 6].includes(p.phase)}
            />
          )}
          {selected && !isTransfer && (
            <article className="card discovered-word" aria-label="发现的英语元素">
              <h3>{selected}</h3>
              {inspected ? (
                <>
                  <p>{inspected.zh}</p>
                  <p lang="en">{inspected.en}</p>
                  <Speak key={selected} text={selected} auto={audio} />
                  <LearningText text={inspected.example} zh={inspected.translation} />
                  <p>{inspected.translation}</p>
                  <p className="muted">{inspected.collocations.join(' · ')}</p>
                  <button
                    className="text-button"
                    onClick={(ev) =>
                      k.open(ev.currentTarget, selected, inspected.example, inspected.translation)
                    }
                  >
                    完整释义与个人词库
                  </button>
                </>
              ) : (
                <>
                  <p>从下面的原文与译文理解当前含义。</p>
                  <button
                    className="text-button"
                    onClick={(ev) => k.open(ev.currentTarget, selected, stage.intro, stage.introZh)}
                  >
                    查看上下文词典
                  </button>
                </>
              )}
            </article>
          )}
        </aside>
        <div className="card journey-lesson" ref={lesson}>
          <p className="eyebrow">
            {stage.title} · {teachingSteps[p.phase]}
          </p>
          {p.phase === 0 && (
            <>
              <h2>从这幅场景里找一找</h2>
              <p role="status">
                已发现 {reviewedCount} / {stage.words.length} 个词语
              </p>
              <progress
                className="word-progress"
                aria-label="发现词语进度"
                value={reviewedCount}
                max={stage.words.length}
              />
              <p>
                {reviewedCount === stage.words.length
                  ? '都找到了！接下来把词语放进句子里。'
                  : '点开标签听发音、看例句。现在不用组织英文回答。'}
              </p>
              <button
                className="button primary"
                disabled={!stage.words.every((w) => p.seen.includes(w[0]))}
                onClick={() => advance(1)}
              >
                学习词汇与表达 <ArrowRight size={17} />
              </button>
            </>
          )}
          {p.phase === 1 && (
            <>
              <h2>理解词语怎样组成表达。</h2>
              <div className="stage-vocabulary">
                {stage.words.map(([term, zh]) => (
                  <button
                    className="word-learning-card"
                    key={term}
                    onClick={(ev) => {
                      if (window.matchMedia('(max-width: 760px)').matches) {
                        const entry = contextualUnit(term);
                        k.open(
                          ev.currentTarget,
                          term,
                          entry?.example || stage.intro,
                          entry?.translation,
                        );
                      } else discover(term);
                    }}
                  >
                    <strong lang="en">{term}</strong>
                    <span>{zh}</span>
                  </button>
                ))}
              </div>
              {stage.expressions.map(([line, zh, why]) => (
                <article className="expression-input" key={line}>
                  <p className="english">
                    <LearningText text={line} zh={zh} />
                  </p>
                  <p>{zh}</p>
                  <p className="note">{why}</p>
                  <Speak text={line} />
                  <button
                    className="text-button"
                    onClick={(ev) => {
                      discover(line);
                      k.open(ev.currentTarget, line, line, zh);
                    }}
                  >
                    查这句表达 / 加入词库
                  </button>
                </article>
              ))}
              <p className="small-text muted">
                先在情境中回忆三个关键词语，其余词语继续探索；看过和收藏不等于掌握。
              </p>
              <button className="button primary" onClick={() => advance(2)}>
                开始情境回忆
              </button>
            </>
          )}
          {p.phase === 2 && unit && nextTerm && (
            <>
              <h2>让词语回到真实表达里。</h2>
              <p>
                情境回忆 {items.filter((term) => p.recognized.includes(term)).length + 1} /{' '}
                {items.length}
              </p>
              <RecallTask
                key={unit.id}
                entry={unit}
                round={recallRound(k.state.records[unit.id])}
                confusedWith={k.state.records[unit.id]?.confusedWith}
                assisted={helped}
                onSupport={helpRecall}
                onCheck={({ correct, selected, detail, answer }) => {
                  if (!correct) {
                    wrong(
                      detail +
                        ' 再读一次情境，留意动作、对象和时间。这里只核对本课原词。需要时可以回看场景与词卡。',
                      unit.id,
                      answer,
                    );
                    return;
                  }
                  const usedHint = selected || helped;
                  const recognized = [...new Set([...p.recognized, nextTerm])];
                  commit({
                    recognized,
                    phase: items.every((term) => recognized.includes(term)) ? 3 : 2,
                    ...(usedHint
                      ? {
                          firstChecks: {
                            ...(p.firstChecks || {
                              vocabulary: true,
                              listening: true,
                              output: true,
                            }),
                            vocabulary: false,
                          },
                        }
                      : {}),
                  });
                  k.update(
                    recordKnowledge(
                      k.state,
                      unit.id,
                      selected ? 'select' : usedHint ? 'assisted' : 'recall',
                    ),
                  );
                  setChoice('');
                  setMessage('');
                }}
              />
            </>
          )}
          {p.phase === 2 && !nextTerm && (
            <button className="button primary" onClick={() => advance(3)}>
              继续听角色表达
            </button>
          )}
          {p.phase === 3 && (
            <>
              <h2>听懂角色的意思。</h2>
              <AutoDialogue
                key={stage.id}
                text={stage.listening.line}
                zh={stage.listening.zh}
                role={stage.role}
                auto={audio}
                hideEnglish
                onReveal={() => {
                  if (p.firstChecks?.listening !== false)
                    commit({
                      firstChecks: {
                        vocabulary: p.mistakes === 0,
                        output: p.mistakes === 0,
                        ...p.firstChecks,
                        listening: false,
                      },
                    });
                }}
              />
              <p>先听，再选对应的行动。可以重听，查看原文或翻译记为借助。</p>
              <h3>{stage.listening.question}</h3>
              <div className="guided-options" role="group" aria-label="听力选项">
                {optionOrder(stage.listening.options, orderKey, 'listen').map((a) => (
                  <button
                    aria-pressed={choice === a}
                    key={a}
                    onClick={() => {
                      setChoice(a);
                      setMessage('');
                    }}
                  >
                    {a}
                  </button>
                ))}
              </div>
              <button
                className="button primary"
                disabled={!choice}
                onClick={() => {
                  if (choice === stage.listening.answer) {
                    commit({ listening: true, phase: 4 });
                    setChoice('');
                    setMessage('');
                  } else wrong(stage.listening.why);
                }}
              >
                检查听力
              </button>
            </>
          )}
          {p.phase === 4 && (
            <>
              <h2>把表达补完整。</h2>
              <p>{stage.cloze.zh}</p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (equivalentOutput(input, stage.cloze.answer, stage.cloze.alternatives)) {
                    commit({ cloze: true, phase: 5 });
                    setInput('');
                    setMessage('');
                  } else
                    wrong(
                      `${stage.cloze.choices ? '' : matchingContrast(input, clozePeers)}这道填空可用 ${stage.cloze.answer}。${stage.cloze.why}`,
                      clozeUnit?.id,
                      input,
                    );
                }}
              >
                <p className="english">
                  {stage.cloze.before}
                  <input
                    aria-label="情境填空"
                    spellCheck="false"
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    maxLength={200}
                  />
                  {stage.cloze.after}
                </p>
                <div className="recall-tools">
                  <button
                    type="button"
                    className="text-button"
                    aria-expanded={clozeHelp === 'initial'}
                    onClick={() => {
                      markCheck('vocabulary');
                      setClozeHelp(clozeHelp === 'initial' ? undefined : 'initial');
                    }}
                  >
                    {clozeHelp === 'initial' ? '收起首字母' : '看首字母'}
                  </button>
                  {clozePeers.length > 0 && (
                    <button
                      type="button"
                      className="text-button"
                      aria-expanded={clozeHelp === 'choices'}
                      onClick={() => {
                        markCheck('vocabulary');
                        setClozeHelp(clozeHelp === 'choices' ? undefined : 'choices');
                      }}
                    >
                      {clozeHelp === 'choices' ? '收起易混项' : '辨析易混项'}
                    </button>
                  )}
                  {clozeHelp === 'initial' && (
                    <strong lang="en">{initials(stage.cloze.answer)}</strong>
                  )}
                </div>
                {clozeHelp === 'choices' && (
                  <div className="guided-options" role="group" aria-label="填空词库">
                    {orderedChoices(stage.cloze.answer, clozePeers, clozeRound, 'cloze').map(
                      (w) => (
                        <button
                          type="button"
                          key={w}
                          aria-pressed={input === w}
                          onClick={() => setInput(w)}
                        >
                          {w}
                        </button>
                      ),
                    )}
                  </div>
                )}
                <p className="muted small-text">
                  只核对本课搭配。
                  {p.firstChecks?.vocabulary === false
                    ? '本段词汇已记录帮助或重试。'
                    : '可按需查看提示。'}
                </p>
                <button className="button primary" disabled={!input.trim()}>
                  检查填空
                </button>
              </form>
            </>
          )}
          {p.phase === 5 && (
            <>
              <h2>先模仿，再表达自己的意思。</h2>
              {!p.imitated && (
                <>
                  <p className="english">
                    <LearningText text={stage.expressions[0][0]} zh={stage.expressions[0][1]} />
                  </p>
                  <Speak text={stage.expressions[0][0]} />
                  <p>听一遍，试着跟读。是否跟读由你确认，不代表发音已合格。</p>
                </>
              )}
              <label className="check-field">
                <input
                  type="checkbox"
                  checked={p.imitated}
                  onChange={(e) =>
                    commit({
                      imitated: e.target.checked,
                      ...(!e.target.checked ? { outputHinted: true } : {}),
                    })
                  }
                />
                我已尝试跟读
              </label>
              {(p.imitated || p.outputHinted || p.outputText) && (
                <>
                  <h3>
                    <LearningText text={stage.output.prompt} zh={stage.output.zh} />
                  </h3>
                  <p>{stage.output.zh}</p>
                  <p className="small-text muted">
                    试试说一句。想不出整句，可以先补一小段，再改成自己的说法。
                  </p>
                  <SentenceFrame
                    key={stage.id}
                    sample={stage.output.answer}
                    draft={p.outputText || ''}
                    onSupport={() => commit({ outputHinted: true })}
                    onUse={(line) => {
                      setTyped(true);
                      setOptionsOpen(false);
                      changeResponse(line);
                      setMessage('');
                    }}
                  />
                  <button
                    className="text-button"
                    onClick={() => {
                      setTyped(!typed);
                      setOptionsOpen(typed);
                      if (typed && !p.outputHinted) commit({ outputHinted: true });
                      setInput(p.outputText || '');
                      setSelfChecked(false);
                      setFeedbackShown(false);
                      setChoice('');
                      setMessage('');
                    }}
                  >
                    {typed ? '使用有支架的选择回答' : '可选：自己输入 / 用语音试一试'}
                  </button>
                  {typed ? (
                    <>
                      <label>
                        我的简单回应
                        <textarea
                          aria-label="我的简单回应"
                          value={input}
                          onChange={(e) => changeResponse(e.target.value)}
                          maxLength={1500}
                        />
                      </label>
                      <VoiceInput onText={changeResponse} />
                      <button
                        className="button ghost"
                        disabled={!input.trim()}
                        onClick={() => {
                          setFeedbackShown(true);
                          if (
                            equivalentOutput(input, stage.output.answer, stage.output.equivalents)
                          ) {
                            setMessage('意思正确，这个简单表达可以完成当前任务。');
                            setChoice(input);
                          } else {
                            if (!p.outputHinted) commit({ outputHinted: true });
                            setMessage(
                              '本地例句尚未覆盖这种说法，不据此判错。请对照沟通目标和例句，核对后可以保留自己的表达。',
                            );
                          }
                        }}
                      >
                        查看表达反馈
                      </button>
                      <div className="answer-hints">
                        {!feedbackShown && (
                          <button
                            className="text-button"
                            disabled={outputHint >= 3}
                            onClick={revealOutputHint}
                          >
                            {['给我一点提示', '看看句首', '查看完整示范', '已查看示范'][outputHint]}
                          </button>
                        )}
                        {outputHint > 0 && !feedbackShown && (
                          <p className="note">
                            {outputHint === 1
                              ? stage.output.intent || stage.output.zh
                              : outputHint === 2
                                ? stage.output.answer.split(' ').slice(0, 2).join(' ') + '…'
                                : stage.output.answer}
                          </p>
                        )}
                        {feedbackShown && (
                          <div className="answer-note">
                            <strong>一种自然说法</strong>
                            <p lang="en">{stage.output.answer}</p>
                            {stage.output.why}
                          </div>
                        )}
                      </div>
                      {feedbackShown &&
                        !equivalentOutput(input, stage.output.answer, stage.output.equivalents) && (
                          <label className="check-field">
                            <input
                              type="checkbox"
                              checked={selfChecked}
                              onChange={(e) => setSelfChecked(e.target.checked)}
                            />
                            我已核对：回应符合沟通目标，没有添加未知事实
                          </label>
                        )}
                      <p className="small-text muted">
                        自主核对可以继续学习，记录为自评；不自动认证意思、自然度或语境。可修改自己的表达再看反馈。
                      </p>
                    </>
                  ) : !optionsOpen ? (
                    <button
                      className="button ghost response-options"
                      onClick={() => {
                        setOptionsOpen(true);
                        commit({ outputHinted: true });
                      }}
                    >
                      看选项回答
                    </button>
                  ) : (
                    <div className="guided-options" role="group" aria-label="简单回应选项">
                      {optionOrder(stage.output.options, orderKey, 'reply').map((a) => (
                        <button
                          aria-pressed={choice === a}
                          key={a}
                          onClick={() => {
                            setChoice(a);
                            setMessage('');
                          }}
                        >
                          <span lang="en">{a}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  <button
                    className="button primary"
                    disabled={
                      !p.imitated ||
                      !(typed ? input.trim() && feedbackShown && (choice || selfChecked) : choice)
                    }
                    onClick={() => {
                      if (typed && selfChecked) finishOutput(input, 'self-checked');
                      else if (
                        equivalentOutput(choice, stage.output.answer, stage.output.equivalents)
                      )
                        finishOutput(choice, typed ? 'reviewed' : 'supported');
                      else wrong(`这条选项和本题想传达的意思有差异。${stage.output.why}`);
                    }}
                  >
                    完成简单回应
                  </button>
                  <p className="small-text muted">
                    无需麦克风也可完整学习。自主复杂表达在高级模式中训练。
                  </p>
                </>
              )}
            </>
          )}
          {p.phase === 6 && (
            <>
              {!isTransfer && (
                <>
                  <h2>这一小段，已经学进生活。</h2>
                  <p>
                    完成 {items.filter((term) => p.recognized.includes(term)).length}{' '}
                    个关键词语的情境回忆、听力理解、填空和回应。其他看过的词语尚未授予掌握。
                  </p>
                  <p className="note">
                    {p.mistakes > 0 && `${p.mistakes} 次调整已记录。`}
                    {p.hinted?.length
                      ? '借助过提示的词语将安排短期巩固。'
                      : '可在「温故知新」查看到期词语。'}{' '}
                    辨认、跟读与自主表达是不同能力；本段不作为流利度或发音认证。
                  </p>
                  <p className="note">
                    我的回应 ·
                    {p.outputMode === 'self-checked'
                      ? '自主核对，尚未自动验证语义'
                      : p.outputMode === 'reviewed'
                        ? p.outputHinted
                          ? '借助提示后完成表达'
                          : '审核同义表达'
                        : '借助表达选择'}
                    {p.outputText && (
                      <span className="response-saved" lang="en">
                        {p.outputText}
                      </span>
                    )}
                  </p>
                  {p.outputMode !== 'self-checked' && p.outputDue && transfer && (
                    <p>在「温故知新」中可以单独重练这句回应，首次借助后约 10 分钟再练。</p>
                  )}
                  {p.outputMode === 'self-checked' && (
                    <p>
                      {!persist
                        ? '本次自评只在当前练习中显示。'
                        : onFinish
                          ? '已记录自主核对结果，可回到本练习查看。'
                          : '已保留原句，10 分钟后可在首页找到「再练一句」。'}
                      自评不会记为词语遗忘。
                    </p>
                  )}
                </>
              )}
              {transfer && <TransferPractice task={transfer} progress={p} save={commit} />}
              {(!isTransfer || p.transfer?.checked) && (
                <>
                  <h3>带走两句表达</h3>
                  {stage.expressions.map(([en, zh]) => (
                    <p key={en}>
                      <LearningText text={en} zh={zh} />
                    </p>
                  ))}
                </>
              )}
              {index < journey.stages.length - 1 ? (
                <button className="button primary" onClick={() => selectStage(index + 1)}>
                  继续：{journey.stages[index + 1].title}
                  <ArrowRight size={17} />
                </button>
              ) : (
                <button className="button primary" onClick={onExit}>
                  回到学习空间，继续下一步
                </button>
              )}
              <button
                className="text-button"
                onClick={() => {
                  commit({}, index, true);
                  setMessage('');
                  setChoice('');
                  setInput('');
                  setTyped(false);
                  setSelfChecked(false);
                  setFeedbackShown(false);
                }}
              >
                再练这一阶段 <RotateCcw size={15} />
              </button>
            </>
          )}
          {message && (
            <p className="note" role="status">
              {message}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
