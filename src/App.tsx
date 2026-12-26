import { KnowledgeProvider } from './components/KnowledgeContext';
import { deferredPage } from './components/RetryBoundary';
import { clearCommunicationDrafts } from './communication-draft';
import { freshKnowledge, recordKnowledge, dueWordIds } from './knowledge-learning';
import { TeachingProvider } from './components/TeachingContext';
import { JourneyPlayer } from './components/JourneyPlayer';
import { lifeJourneys } from './life-content';
import { officeLab } from './office-lab';
import { journeyPlan, dueResponses } from './journey-learning';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  BookOpen,
  LibraryBig,
  ChevronRight,
  CircleHelp,
  Compass,
  Home,
  Leaf,
  RotateCcw,
  Settings2,
  TrendingUp,
  X,
} from 'lucide-react';
import type { OutputEvidence } from './components/CommunicationPlayer';
import { findCommunicationScene } from './advanced-content';
import type { CommunicationScene } from './scene-schema';
import { lessons, type SceneId } from './content';
import {
  addTime,
  canOpen,
  dayKey,
  dueLessons,
  finishLesson,
  finishScene,
  freshState,
  loadProgress,
  saveProgress,
  nextLesson,
  parseState,
  reviewSkill,
  type LearningState,
} from './learning';
import type { Page } from './types';
import { Brand } from './components/Brand';
import { LessonPlayer } from './components/LessonPlayer';
import { ScenePlayer } from './components/ScenePlayer';
import { Onboarding } from './pages/Onboarding';
import { ReviewPanel } from './pages/Review';
import { HomePage } from './pages/Home';
import { PathPage } from './pages/Path';
import { ProgressPage } from './pages/Progress';
import { SettingsPage } from './pages/Settings';
const navigation = [
  { id: 'home', label: '今日学习', short: '今日', icon: Home },
  { id: 'path', label: '学习路径', short: '路径', icon: BookOpen },
  { id: 'knowledge', label: '知识与词库', short: '词库', icon: BookOpen },
  { id: 'books', label: '书本课程', short: '书本', icon: LibraryBig },
  { id: 'explore', label: '场景探索', short: '场景', icon: Compass },
  { id: 'review', label: '温故知新', short: '复习', icon: RotateCcw },
  { id: 'progress', label: '学习记录', short: '记录', icon: TrendingUp },
] as const;
const KnowledgePage = deferredPage(
  '知识与词库',
  'pages/Knowledge',
  () => import('./pages/Knowledge'),
  'KnowledgePage',
);
const BooksPage = deferredPage(
  '书本课程',
  'pages/Books',
  () => import('./pages/Books'),
  'BooksPage',
);
const ExplorePage = deferredPage(
  '场景探索',
  'pages/Explore',
  () => import('./pages/Explore'),
  'ExplorePage',
);
const CommunicationPlayer = deferredPage(
  '沟通练习',
  'components/CommunicationPlayer',
  () => import('./components/CommunicationPlayer'),
  'CommunicationPlayer',
);
const storageConflict = '另一页面已更改本地记录。这里已暂停保存，请导出当前学习备份后刷新页面。';
export default function App() {
  const [initial] = useState(loadProgress);
  const storage = useRef({ ...initial });
  const [state, setState] = useState<LearningState>(initial.state);
  const [storageIssue, setStorageIssue] = useState(
    initial.protected
      ? '本地记录无法读取。已暂停保存，原记录不会被临时学习覆盖。请先保留原始记录，再导入可用备份。'
      : '',
  );
  const [page, setPage] = useState<Page>('home');
  const [bookDraft, setBookDraft] = useState(false);
  const [lessonId, setLessonId] = useState<string | null>(null);
  const [sceneId, setSceneId] = useState<SceneId | null>(null);
  const [journeyId, setJourneyId] = useState<string | null>(null);
  const [initialStageId, setInitialStageId] = useState<string>();
  const [focusTerm, setFocusTerm] = useState<string>();
  function openJourney(id: string, stageId?: string) {
    setInitialStageId(stageId);
    setLessonId(null);
    setSceneId(null);
    setJourneyId(id);
    setNotice('');
  }
  const [customScene, setCustomScene] = useState<CommunicationScene | undefined>();
  function selectScene(id: SceneId, term?: string) {
    setFocusTerm(term);
    setJourneyId(null);
    setCustomScene(undefined);
    setSceneId(id);
  }
  function openCustom(scene: CommunicationScene) {
    setJourneyId(null);
    setCustomScene(scene);
    setSceneId(scene.id);
  }
  const [notice, setNotice] = useState('');
  const [showHelp, setShowHelp] = useState(false);
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    if (state === storage.current.state) return;
    const result = saveProgress(state, storage.current);
    if (result === 'saved') setStorageIssue('');
    if (result === 'changed') setStorageIssue(storageConflict);
    if (result === 'unavailable') {
      setStorageIssue(
        '浏览器未能保存数据。当前会话仍可学习，请到设置中导出备份；刷新后可能丢失进度。',
      );
    }
  }, [state]);
  const learningActive = Boolean(
    (lessonId ||
      sceneId ||
      journeyId ||
      page === 'review' ||
      page === 'knowledge' ||
      page === 'books') &&
    state.profile,
  );
  useEffect(() => {
    if (!learningActive) return;
    let last = Date.now();
    const timer = window.setInterval(() => {
      const now = Date.now();
      if (document.visibilityState === 'visible')
        setState((s) => addTime(s, (now - last) / 1000, now));
      last = now;
    }, 15000);
    const reset = () => {
      last = Date.now();
    };
    document.addEventListener('visibilitychange', reset);
    return () => {
      window.clearInterval(timer);
      if (document.visibilityState === 'visible')
        setState((s) => addTime(s, (Date.now() - last) / 1000));
      document.removeEventListener('visibilitychange', reset);
    };
  }, [learningActive]);
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    main.current?.focus({ preventScroll: true });
    window.speechSynthesis?.cancel();
  }, [page, lessonId, sceneId, journeyId, Boolean(state.profile)]);
  function saveOutputs(scene: SceneId, outputs: OutputEvidence[], courseId?: string) {
    setState((s) => ({
      ...s,
      outputs: [...(s.outputs || []), { scene, courseId, at: Date.now(), turns: outputs }].slice(
        -100,
      ),
    }));
  }
  const current = nextLesson(state);
  const due = dueLessons(state);
  const wordDue = dueWordIds(state.knowledge);
  const totalDue = due.length + wordDue.length + dueResponses(state.journeys).length;
  const lesson = lessons.find((l) => l.id === lessonId);
  function navigate(to: Page) {
    if (page === 'books' && to !== 'books') {
      if (bookDraft && !window.confirm('当前书稿或进度尚未保存。确定离开书本课程吗？')) return;
      setBookDraft(false);
    }
    setJourneyId(null);
    setPage(to);
    setLessonId(null);
    setSceneId(null);
    setNotice('');
  }
  function openLesson(id: string) {
    setJourneyId(null);
    if (canOpen(state, id)) {
      setPage('home');
      setSceneId(null);
      setLessonId(id);
    } else setNotice('先完成前面的必修课，再继续这一步。');
  }
  function startToday() {
    if (dueWordIds(state.knowledge).length) return navigate('review');
    const plan = journeyPlan(
      state.journeys || {},
      state.knowledge?.goal || 'work',
      state.profile?.minutes || 20,
    );
    openJourney(plan.journey.id, plan.journey.stages[plan.stage].id);
  }
  function continueCourse() {
    if (due.length) navigate('review');
    else if (current) openLesson(current.id);
    else navigate('explore');
  }
  function download(contents: string, filename: string, type: string) {
    const blob = new Blob([contents], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }
  function exportData() {
    download(
      JSON.stringify(state, null, 2),
      `little-by-little-${dayKey()}.json`,
      'application/json',
    );
    setNotice('学习记录已导出。请妥善保管备份文件。');
  }
  // Imports and resets must finish writing before replacing the visible
  // session or discarding its temporary drafts. Always compare against the
  // original snapshot, even when the learner has confirmed a replacement.
  function replaceProgress(next: LearningState) {
    const candidate = { ...storage.current, state: next, protected: false };
    const result = saveProgress(next, candidate);
    if (result !== 'saved') {
      if (result === 'changed') {
        storage.current.protected = true;
        setStorageIssue(storageConflict);
      }
      setNotice(
        result === 'changed'
          ? '没有替换本机记录，当前学习内容和草稿已保留。'
          : '未能写入本机记录。当前学习内容和草稿已保留，请检查浏览器存储空间和权限后重试。',
      );
      return false;
    }
    storage.current = candidate;
    clearCommunicationDrafts();
    setStorageIssue('');
    setState(next);
    return true;
  }
  async function importData(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    const original = storage.current.raw;
    setNotice('');
    try {
      if (file.size > 24 * 1024 * 1024) {
        setNotice('无法导入超过 24 MiB 的学习备份，现有数据未改变。');
        return;
      }
      const raw = await file.text();
      if (!input.isConnected || input.files?.[0] !== file) return;
      const imported = parseState(raw);
      if (storage.current.raw !== original) {
        setNotice('读取备份期间学习记录有更新。请先导出当前进度，再选择要导入的文件。');
        return;
      }
      if (
        !window.confirm(
          '导入会替换本机学习记录和临时学习进度，并清除临时对话草稿。请先导出需要的记录。确认替换吗？',
        )
      )
        return;
      if (replaceProgress(imported)) setNotice('备份已导入，学习进度已恢复。');
    } catch {
      if (input.isConnected && input.files?.[0] === file)
        setNotice('无法导入。请选择可读取的一步英语学习备份，现有数据未改变。');
    } finally {
      if (input.files?.[0] === file) input.value = '';
    }
  }
  const recovery = storageIssue && (
    <div className="notice warning" role="alert">
      <div>
        <p>{storageIssue}</p>
        {storage.current.protected &&
          initial.protected &&
          initial.raw !== null &&
          storage.current.raw === initial.raw && (
            <>
              <p>原始文件未经校验，可能包含私人信息，仅供本机修复。请勿上传或分享。</p>
              <button
                className="button ghost"
                onClick={() =>
                  download(initial.raw!, `local-recovery-${dayKey()}.txt`, 'text/plain')
                }
              >
                导出原始记录
              </button>
            </>
          )}
        {!state.profile && (
          <label className="button ghost">
            导入学习备份
            <input
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={importData}
            />
          </label>
        )}
        {!state.profile && notice && <p>{notice}</p>}
      </div>
    </div>
  );
  if (!state.profile)
    return (
      <>
        {recovery}
        <Onboarding
          onStart={(profile) =>
            setState((s) => ({
              ...s,
              profile,
              knowledge: { ...freshKnowledge(), goal: profile.goal || 'work' },
            }))
          }
        />
      </>
    );
  return (
    <TeachingProvider
      records={state.journeys || {}}
      update={(journeys) => setState((s) => ({ ...s, journeys }))}
    >
      <KnowledgeProvider
        state={state.knowledge || freshKnowledge()}
        update={(knowledge) => setState((s) => ({ ...s, knowledge }))}
      >
        <div className="app-shell">
          <a className="skip-link" href="#main">
            跳到主内容
          </a>
          <aside className="sidebar">
            <Brand />
            <div className="nav-group-title">你的学习空间</div>
            <nav aria-label="主导航">
              {navigation.map((n) => (
                <button
                  key={n.id}
                  className={`nav-item ${page === n.id && !lessonId && !sceneId && !journeyId ? 'active' : ''}`}
                  aria-current={
                    page === n.id && !lessonId && !sceneId && !journeyId ? 'page' : undefined
                  }
                  onClick={() => navigate(n.id)}
                >
                  <n.icon size={20} />
                  <span className="nav-label">{n.label}</span>
                  <span className="nav-short" aria-hidden="true">
                    {n.short}
                  </span>
                  {n.id === 'review' && totalDue > 0 && <b>{totalDue}</b>}
                </button>
              ))}
            </nav>
            <div className="sidebar-note">
              <span className="plant-icon">
                <Leaf size={32} />
              </span>
              <strong>
                每天一点，
                <br />
                离世界近一点。
              </strong>
              <p>Every little step counts.</p>
            </div>
            <button
              className={`nav-item settings-nav ${page === 'settings' ? 'active' : ''}`}
              onClick={() => navigate('settings')}
            >
              <Settings2 size={20} />
              <span>学习设置</span>
            </button>
            <div className="sidebar-footer">
              <span className="avatar">L</span>
              <div>
                英语学习者
                <small>
                  {state.profile.level === 'beginner'
                    ? 'Beginner'
                    : state.profile.level === 'advanced'
                      ? 'C1 挑战'
                      : 'B1–B2 主路径'}{' '}
                  · 每日 {state.profile.minutes} 分钟
                </small>
              </div>
            </div>
          </aside>
          <main id="main" tabIndex={-1} ref={main}>
            <header className="topbar">
              <div className="breadcrumb">
                <span>我的学习空间</span>
                <ChevronRight size={14} />
                {lesson
                  ? '课程学习'
                  : sceneId
                    ? '生活英语'
                    : page === 'settings'
                      ? '学习设置'
                      : navigation.find((n) => n.id === page)?.label}
              </div>
              <div className="topbar-right">
                <span className="local-label">
                  <span />
                  {storageIssue
                    ? '本地记录未能保存'
                    : page === 'books'
                      ? '书本单独保存'
                      : '本地记录已保存'}
                </span>
                <button
                  className="icon-button"
                  aria-label="学习帮助"
                  onClick={() => setShowHelp(!showHelp)}
                >
                  <CircleHelp size={20} />
                </button>
                <span className="avatar small-avatar">L</span>
              </div>
            </header>
            {recovery}
            {notice && (
              <div className="notice" role="status">
                {notice}
              </div>
            )}
            {showHelp && (
              <div className="notice help">
                <div>
                  <strong>一步英语如何帮助你？</strong>
                  <p>
                    先观察和学词，再听、模仿并回应。卡住时可以看提示、辨析易混项或用句框。学习记录保存在当前浏览器，换设备需导入备份。书本课程需要单独保存和备份。语音不作为发音评分。
                  </p>
                </div>
                <button
                  className="icon-button"
                  aria-label="关闭帮助"
                  onClick={() => setShowHelp(false)}
                >
                  <X size={18} />
                </button>
              </div>
            )}
            <div className="page-content">
              {journeyId ? (
                <JourneyPlayer
                  key={journeyId}
                  initialStageId={initialStageId}
                  journey={[...lifeJourneys, officeLab].find((j) => j.id === journeyId)!}
                  office3d={journeyId === officeLab.id}
                  onExit={() => navigate('home')}
                />
              ) : lesson?.track ? (
                <CommunicationPlayer
                  returnHome={() => navigate('home')}
                  key={lesson.id}
                  id={lesson.scene}
                  lesson={lesson}
                  onExit={() => navigate('home')}
                  onNext={openLesson}
                  onFinish={(correct, mistakes, outputs) => {
                    setState((s) => finishLesson(s, lesson.id, correct, mistakes));
                    saveOutputs(lesson.scene, outputs, lesson.id);
                  }}
                />
              ) : lesson ? (
                <LessonPlayer
                  key={lesson.id}
                  lesson={lesson}
                  onExit={() => navigate('home')}
                  onNext={openLesson}
                  onFinish={(correct, mistakes) =>
                    setState((s) => finishLesson(s, lesson.id, correct, mistakes))
                  }
                />
              ) : sceneId && findCommunicationScene(sceneId) ? (
                <CommunicationPlayer
                  returnHome={() => navigate('home')}
                  key={sceneId}
                  id={sceneId}
                  definition={customScene}
                  challenge={
                    customScene
                      ? customScene.customization?.level === 'C1'
                      : state.profile.level === 'advanced'
                  }
                  onExit={() => navigate(customScene?.knowledgeIds ? 'knowledge' : 'explore')}
                  onFinish={(_correct, mistakes, outputs) => {
                    setState((s) => {
                      const finished = finishScene(s, sceneId, mistakes);
                      // Guided vocabulary already recorded each checked item. A
                      // later listening or output result is not another word test.
                      if (!customScene?.knowledgeIds || outputs.some((o) => o.guided))
                        return finished;
                      let knowledge = s.knowledge || freshKnowledge();
                      for (const id of customScene.knowledgeIds) {
                        knowledge = recordKnowledge(
                          knowledge,
                          id,
                          'practice',
                          outputs.map((o) => o.text).join(' '),
                        );
                        if (_correct !== 3 || mistakes > 0 || outputs.some((o) => o.revised))
                          knowledge = recordKnowledge(knowledge, id, 'again');
                      }
                      return { ...finished, knowledge };
                    });
                    saveOutputs(sceneId, outputs);
                  }}
                />
              ) : sceneId ? (
                <ScenePlayer
                  key={sceneId}
                  id={sceneId}
                  focusTerm={focusTerm}
                  onExit={() => navigate('explore')}
                  onFinish={(mistakes) => setState((s) => finishScene(s, sceneId, mistakes))}
                />
              ) : (
                <>
                  {page === 'home' && (
                    <HomePage
                      state={state}
                      navigate={navigate}
                      openLesson={openLesson}
                      setSceneId={selectScene}
                      startToday={startToday}
                      continueCourse={continueCourse}
                      onJourney={openJourney}
                    />
                  )}
                  {page === 'knowledge' && (
                    <KnowledgePage
                      returnHome={() => navigate('home')}
                      onBooks={() => navigate('books')}
                      onOpen={openCustom}
                      advanced={state.profile?.level === 'advanced'}
                      onJourney={openJourney}
                      onBasic={selectScene}
                    />
                  )}
                  {page === 'books' && (
                    <BooksPage
                      guard={setBookDraft}
                      returnHome={() => {
                        setBookDraft(false);
                        setPage('home');
                      }}
                    />
                  )}
                  {page === 'path' && (
                    <PathPage
                      state={state}
                      openLesson={openLesson}
                      onLevel={(level) =>
                        setState((s) => ({
                          ...s,
                          profile: s.profile ? { ...s.profile, level } : null,
                        }))
                      }
                    />
                  )}
                  {page === 'explore' && (
                    <ExplorePage
                      returnHome={() => navigate('home')}
                      onCustom={openCustom}
                      state={state}
                      setSceneId={selectScene}
                      onJourney={openJourney}
                      onLevel={(level) =>
                        setState((s) => ({
                          ...s,
                          profile: s.profile ? { ...s.profile, level } : null,
                        }))
                      }
                    />
                  )}
                  {page === 'review' && (
                    <ReviewPanel
                      state={state}
                      onBooks={() => navigate('books')}
                      onExit={() => navigate('home')}
                      onSupport={(id) =>
                        setState((s) => ({
                          ...s,
                          skills: { ...s.skills, [id]: { ...s.skills[id], pendingSupport: true } },
                        }))
                      }
                      onReview={(id, correct) => setState((s) => reviewSkill(s, id, correct))}
                    />
                  )}
                  {page === 'progress' && (
                    <ProgressPage state={state} navigate={navigate} exportData={exportData} />
                  )}
                  {page === 'settings' && (
                    <SettingsPage
                      state={state}
                      setState={setState}
                      exportData={exportData}
                      importData={importData}
                      onReset={() => {
                        if (
                          window.confirm(
                            storage.current.protected
                              ? '当前已暂停保存。确认清空本机原记录和临时学习进度？请先导出需要的记录。'
                              : '确定清空本浏览器的学习记录吗？请先导出备份。不会删除本机书架和个人模型配置。',
                          )
                        ) {
                          if (replaceProgress(freshState())) navigate('home');
                        }
                      }}
                    />
                  )}
                </>
              )}
              <footer className="page-footer">
                <span>
                  <Leaf size={14} />
                  Little by little, a little becomes a lot.
                </span>
                <span>一步英语 · 本地学习，轻松开始</span>
              </footer>
            </div>
          </main>
        </div>
      </KnowledgeProvider>
    </TeachingProvider>
  );
}
