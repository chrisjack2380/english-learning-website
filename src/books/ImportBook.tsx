import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpenCheck,
  Check,
  ChevronLeft,
  Download,
  FileScan,
  LockKeyhole,
  RotateCw,
  ScanText,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { exportProof, restoreProof } from './proof';
import {
  currentEdition,
  maxBookLength,
  maxPageLength,
  maxPages,
  studyItems,
  type Course,
} from './course';
import {
  openSource,
  pageRange,
  readyPages,
  rotate,
  textSource,
  type DraftPage,
  type ScanLanguage,
  type Source,
} from './source';
import { ProofWarnings, suspicious } from './ProofWarnings';
import { readPages } from './recognition';

const sample = `Unit 1 · At the station
Mia: When does the next train leave?
Ben: It leaves at eight fifteen.
Mia: Which platform should we go to?
Ben: Let's check the departure board.
先看这段交谈中，两人怎样询问时间和地点。
---
Unit 2 · A change of plan
Ben: The train is running late.
Mia: Let's wait by the ticket office.
两个人决定在售票处旁等候。`;

function SourcePreview({ source, page }: { source: Source; page: DraftPage }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [zoom, setZoom] = useState(false);
  const [original, setOriginal] = useState('');
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const target = canvas.current;
    async function render() {
      if (source.type === 'text') {
        const text = await source.text(page.number);
        if (!controller.signal.aborted) setOriginal(text);
      } else if (target) {
        const image = document.createElement('canvas');
        try {
          await source.draw(page.number, image, controller.signal);
          if (!controller.signal.aborted) {
            rotate(image, page.angle || 0);
            target.width = image.width;
            target.height = image.height;
            target.getContext('2d')!.drawImage(image, 0, 0);
          }
        } finally {
          image.width = image.height = 0;
        }
      }
    }
    void render().catch(() => {
      if (!controller.signal.aborted) setError(true);
    });
    return () => {
      controller.abort();
      if (target) target.width = target.height = 0;
    };
  }, [source, page.number, page.angle]);
  return (
    <div className="page-preview">
      <div className="row spread">
        <strong>原页 · {page.number}</strong>
        {source.type !== 'text' && (
          <button
            className="text-button"
            type="button"
            aria-pressed={zoom}
            onClick={() => setZoom(!zoom)}
          >
            {zoom ? (
              <>
                <ZoomOut size={16} />
                适合宽度
              </>
            ) : (
              <>
                <ZoomIn size={16} />
                放大原页
              </>
            )}
          </button>
        )}
      </div>
      <div className={'page-image' + (zoom ? ' zoom' : '')} tabIndex={0} aria-label="原页预览">
        {error ? (
          <p>原页暂时无法预览。请先对照自己的原文件。</p>
        ) : source.type === 'text' ? (
          <p>{original}</p>
        ) : (
          <canvas ref={canvas} aria-label={'第 ' + page.number + ' 页原图'} />
        )}
      </div>
    </div>
  );
}

const statusNames = { accepted: '已校对', check: '待校对', waiting: '待识别', excluded: '已跳过' };
const kinds = { pdf: 'PDF 文字层', scan: '扫描识别', text: '原始文本', manual: '手动校对稿' };
function hasRisk(p: DraftPage) {
  return (
    !!p.error || (p.confidence !== undefined && p.confidence < 80) || suspicious(p.text).length > 0
  );
}

export function ImportBook({
  onCreate,
  onOpenBackup,
  guard,
}: {
  onCreate: (course: Course, save: boolean) => void;
  onOpenBackup: (file: File) => void;
  guard: (value: boolean) => void;
}) {
  const [source, setSource] = useState<Source>();
  const [title, setTitle] = useState('');
  const [range, setRange] = useState([1, 1]);
  const [language, setLanguage] = useState<ScanLanguage>('eng');
  const [force, setForce] = useState(false);
  const [drafts, setDrafts] = useState<DraftPage[]>([]);
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [save, setSave] = useState(false);
  const [paste, setPaste] = useState(false);
  const [typed, setTyped] = useState('');
  const [drag, setDrag] = useState(false);
  const [processed, setProcessed] = useState(0);
  const [desired, setDesired] = useState(0);
  const [replacing, setReplacing] = useState(false);
  const action = useRef<AbortController | null>(null);
  const opened = useRef<Source | null>(null);
  const chooser = useRef<HTMLInputElement>(null);
  const backup = useRef<HTMLInputElement>(null);
  const resume = useRef<HTMLInputElement>(null);
  const [copying, setCopying] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const current = drafts[index];
  const ready = useMemo(() => readyPages(drafts), [drafts]);
  const alerts = useMemo(
    () => (busy ? [] : drafts.map((p) => p.state === 'check' && hasRisk(p))),
    [busy, drafts],
  );
  const flagged = useMemo(() => ready.filter((p) => suspicious(p.text).length > 0), [ready]);
  const pending = drafts.filter((p) => p.state === 'waiting');
  const reviewed = drafts.filter((p) => p.state === 'accepted').length;
  const skipped = drafts.filter((p) => p.state === 'excluded').length;
  const analyses = useMemo(() => (ready.length ? studyItems(ready) : []), [ready]);
  const chapterCount = useMemo(
    () => new Set(analyses.map((a) => a.heading).filter(Boolean)).size,
    [analyses],
  );
  const pageCount = useMemo(() => new Set(analyses.map((a) => a.page)).size, [analyses]);
  useEffect(
    () => () => {
      action.current?.abort();
      opened.current?.close();
    },
    [],
  );
  useEffect(() => {
    guard(Boolean(source || typed || busy));
  }, [source, typed, busy, guard]);
  function showPage(i: number) {
    setIndex(i);
    setReplacing(false);
    setError('');
    requestAnimationFrame(() => heading.current?.focus());
  }
  function reset() {
    action.current?.abort();
    opened.current?.close();
    opened.current = null;
    setSource(undefined);
    setTyped('');
    setDrafts([]);
    setError('');
    setStatus('');
    setIndex(0);
    setBusy(false);
    setReplacing(false);
    setSave(false);
  }
  async function load(files?: File[]) {
    if (busy || source) return;
    if (files && typed.trim() && !window.confirm('有一份粘贴的原文尚未导入，确定改用所选文件吗？'))
      return;
    const job = new AbortController();
    action.current = job;
    setDesired(0);
    setError('');
    setStatus('正在打开本机资料…');
    setBusy(true);
    try {
      const openedSource = files
        ? await openSource(files, job.signal)
        : textSource(typed ? '我的学习资料' : '示例 · 车站对话', typed || sample);
      if (job.signal.aborted) {
        openedSource.close();
        return;
      }
      opened.current = openedSource;
      setSource(openedSource);
      setTitle(openedSource.title);
      setRange([1, Math.min(openedSource.count, maxPages)]);
      setForce(false);
      setStatus('');
      setPaste(false);
    } catch (e) {
      if (!job.signal.aborted)
        setError(e instanceof Error ? e.message : '打开失败，请换一个文件。');
    } finally {
      if (!job.signal.aborted) setBusy(false);
    }
  }
  function change(number: number, patch: Partial<DraftPage>) {
    setDrafts((prev) => prev.map((p) => (p.number === number ? { ...p, ...patch } : p)));
  }
  async function proof(file?: File) {
    if (!source || busy || copying) return;
    setCopying(true);
    setError('');
    try {
      if (file) {
        const copy = await restoreProof(source, file);
        setLanguage(copy.language);
        setForce(copy.force);
        setTitle(copy.title);
        setDrafts(copy.pages);
        showPage(copy.index);
      } else await exportProof(source, { language, force, title, pages: drafts, index });
    } catch (e) {
      setError(e instanceof Error ? e.message : '处理校对备份失败，请保留当前页面。');
    } finally {
      setCopying(false);
    }
  }
  async function run(pages: DraftPage[], rescan = false) {
    if (!source || busy || copying || !pages.length) return;
    const job = new AbortController();
    action.current = job;
    setError('');
    setStatus('准备书页…');
    setBusy(true);
    setReplacing(false);
    setDesired(pages.length);
    setProcessed(0);
    let count = 0;
    // Stop at a page boundary so even a partially read book can be backed up.
    let remaining = maxBookLength - drafts.reduce((total, d) => total + d.text.length, 0);
    try {
      await readPages({
        source,
        pages,
        language,
        force: force || rescan,
        signal: job.signal,
        progress: (n, msg) => {
          if (!job.signal.aborted) setStatus('第 ' + n + ' 页 · ' + msg);
        },
        receive: (d) => {
          if (!job.signal.aborted) {
            const size = d.text.length - (pages[count]?.text.length || 0);
            if (size > remaining) {
              job.abort();
              setError(
                '这批书页超过 300 万字符，已停在第 ' +
                  d.number +
                  ' 页前。请导出校对进度，或先学已读取的部分，剩余页另行导入。',
              );
              setStatus('');
              setBusy(false);
              return;
            }
            remaining -= size;
            change(d.number, { ...d, error: d.error });
            setProcessed(++count);
          }
        },
      });
      if (!job.signal.aborted && count < pages.length)
        setError('识别暂停，已保留读取到的页面。可重试剩余页面或手动补录。');
    } catch {
      if (!job.signal.aborted) setError('识别中断，已保留现有内容。可以继续识别或手动补录。');
    } finally {
      if (!job.signal.aborted) {
        setStatus('');
        setBusy(false);
        requestAnimationFrame(() => heading.current?.focus());
      }
    }
  }
  function start() {
    if (!source) return;
    const numbers = pageRange(range[0], range[1], source.count);
    if (!numbers.length) {
      setError('请输入有效的起止页，每次最多 1,000 页。');
      return;
    }
    const initial: DraftPage[] = numbers.map((number) => ({
      number,
      kind: 'manual',
      text: '',
      state: 'waiting',
    }));
    setDrafts(initial);
    void run(initial);
  }
  function accept(accepted: boolean) {
    change(current.number, { state: accepted ? 'accepted' : 'excluded' });
    const unfinished = (p: DraftPage, i: number) =>
      i !== index && (p.state === 'check' || p.state === 'waiting');
    const next = drafts.findIndex((p, i) => i > index && unfinished(p, i));
    const wrap = next === -1 ? drafts.findIndex(unfinished) : next;
    if (wrap !== -1) showPage(wrap);
    else requestAnimationFrame(() => document.getElementById('course-summary')?.focus());
  }
  const languageField = source?.type !== 'text' && (
    <label>
      扫描识别语言
      <select
        value={language}
        disabled={busy}
        onChange={(ev) => setLanguage(ev.target.value as ScanLanguage)}
      >
        <option value="eng">英语</option>
        <option value="eng+chi_sim">英语 + 简体中文</option>
      </select>
    </label>
  );
  return (
    <section className="import-book">
      {!source && !busy && (
        <>
          <div
            className={'book-drop' + (drag ? ' drag' : '')}
            onDragOver={(ev) => {
              ev.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(ev) => {
              ev.preventDefault();
              setDrag(false);
              if (ev.dataTransfer.files.length) void load(Array.from(ev.dataTransfer.files));
            }}
          >
            <div className="book-drop-copy">
              <span className="eyebrow">FROM PAGE TO PRACTICE</span>
              <h2>读懂原句，练会表达。</h2>
              <p>导入书页，核对原文。先读懂，再回想，最后自己说。</p>
              <div className="row wrap">
                <button className="button primary" onClick={() => chooser.current?.click()}>
                  <Upload size={17} />
                  选择书籍或图片
                </button>
                <button
                  className="button ghost"
                  onClick={() => setPaste(!paste)}
                  aria-expanded={paste}
                >
                  粘贴文本
                </button>
              </div>
              <input
                ref={chooser}
                type="file"
                aria-label="选择书本文件"
                multiple
                hidden
                accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.md"
                onChange={(ev) => {
                  const files = Array.from(ev.target.files || []);
                  ev.target.value = '';
                  if (files.length) void load(files);
                }}
              />
              <p className="small-text">PDF · JPG · PNG · WebP · TXT · MD　共 250 MB 以内</p>
            </div>
            <div className="paper-stack" aria-hidden="true">
              <div>
                <span>01</span>
                <BookOpenCheck size={36} strokeWidth={1.4} />
                <i />
                <i />
                <b />
                <i />
                <i />
              </div>
            </div>
          </div>
          {paste && (
            <div className="paste-page">
              <label>
                粘贴书本原文
                <textarea
                  spellCheck="false"
                  autoComplete="off"
                  maxLength={maxBookLength}
                  rows={6}
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  placeholder="用单独一行 --- 分页，长文自动分段"
                />
              </label>
              <button
                className="button primary"
                disabled={!typed.trim()}
                onClick={() => void load()}
              >
                分析文本
              </button>
            </div>
          )}
          <div className="row spread wrap book-links">
            <button className="text-button" disabled={!!typed} onClick={() => void load()}>
              <ScanText size={16} />
              用两页示例试学
            </button>
            <button
              className="text-button"
              disabled={!!typed}
              onClick={() => backup.current?.click()}
            >
              导入书本课程备份
            </button>
            <input
              type="file"
              ref={backup}
              hidden
              aria-label="选择书本备份"
              accept=".json"
              onChange={(ev) => {
                const file = ev.target.files?.[0];
                ev.target.value = '';
                if (file) onOpenBackup(file);
              }}
            />
          </div>
          <p className="book-privacy">
            <LockKeyhole size={16} />
            文件在浏览器中处理，仅加载本站识别组件。请只使用有权学习的资料。原始文件不会存入书架或发送给模型。
          </p>
        </>
      )}
      {source && (
        <header className="book-top row spread wrap">
          <div>
            <span className="eyebrow">{current ? '02 · 核对书页' : '01 · 导入范围'}</span>
            <h2 tabIndex={-1} ref={heading}>
              {current ? '逐页校对' : '选择要学的部分'}
            </h2>
          </div>
          {!busy && (
            <button
              className="text-button"
              disabled={copying}
              onClick={() => {
                if (!drafts.length || window.confirm('将放弃这份未生成的校对稿，确定更换资料吗？'))
                  reset();
              }}
            >
              <X size={15} />
              更换资料
            </button>
          )}
        </header>
      )}
      {source && !busy && !current && (
        <div className="card book-block">
          <label>
            书名
            <input
              spellCheck={false}
              maxLength={120}
              value={title}
              onChange={(ev) => setTitle(ev.target.value)}
            />
          </label>
          <p>
            {source.type === 'text'
              ? '按文本分隔符和长度分段'
              : source.type === 'images'
                ? '图片按文件名自然排序'
                : '按 PDF 文件页序编号，可能与印刷页码不同'}{' '}
            · 共 {source.count} 页
          </p>
          <div className="book-fields">
            {['起始页', '结束页'].map((label, i) => (
              <label key={i}>
                {label}
                <input
                  type="number"
                  min={1}
                  max={source.count}
                  value={range[i] || ''}
                  onChange={(ev) =>
                    setRange(range.map((n, j) => (i === j ? Number(ev.target.value) : n)))
                  }
                />
              </label>
            ))}
            {languageField}
          </div>
          {source.type === 'pdf' && (
            <label className="check-field">
              <input
                type="checkbox"
                checked={force}
                onChange={(ev) => setForce(ev.target.checked)}
              />
              全部按图片识别（文字层乱码或有缺页时用）
            </label>
          )}
          <p className="muted small-text">
            一次最多 1,000 页、300
            万字符。扫描本建议先选一章，首次识别需加载语言包。双栏、手写、模糊图片可能识别不准。
          </p>
          <div className="row wrap">
            <button className="button primary" onClick={start} disabled={copying || !title.trim()}>
              <FileScan size={17} />
              开始读取
            </button>
            <button
              className="button ghost"
              disabled={copying}
              onClick={() => resume.current?.click()}
            >
              接着校对上次的书
            </button>
            <input
              type="file"
              ref={resume}
              hidden
              aria-label="选择校对进度备份"
              accept=".json"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void proof(file);
              }}
            />
          </div>
          <p className="muted small-text">如已导出校对进度，请选回同一份原书，再载入校对备份。</p>
        </div>
      )}
      {error && (
        <p className="book-error" role="alert">
          {error}
        </p>
      )}
      {copying && <p role="status">正在本机核对原书与校对进度…</p>}
      {busy && (
        <div className="card book-block">
          <strong role="status">{status}</strong>
          {desired > 0 && (
            <>
              <p>
                {processed} / {desired} 页
              </p>
              <progress aria-label="书页读取进度" value={processed} max={desired} />
            </>
          )}
          <button
            className="button ghost"
            onClick={() => {
              action.current?.abort();
              setBusy(false);
              setStatus('');
              if (current) setError('已暂停，完成的书页仍在。可以继续识别剩余页面。');
            }}
          >
            停止读取
          </button>
        </div>
      )}
      {!busy && source && current && (
        <>
          <div className="row spread wrap page-nav">
            <button
              className="button ghost"
              disabled={index === 0}
              onClick={() => showPage(index - 1)}
            >
              <ChevronLeft size={15} />
              上一页
            </button>
            <select
              aria-label="校对页码"
              value={index}
              onChange={(ev) => showPage(Number(ev.target.value))}
            >
              {drafts.map((p, i) => (
                <option key={p.number} value={i}>
                  第 {p.number} 页 · {statusNames[p.state]} {alerts[i] ? '· 需留意' : ''}
                </option>
              ))}
            </select>
            <button
              className="button ghost"
              disabled={index === drafts.length - 1}
              onClick={() => showPage(index + 1)}
            >
              下一页
              <ArrowRight size={15} />
            </button>
          </div>
          <div className="proof-grid">
            <SourcePreview
              key={current.number + '-' + (current.angle || 0)}
              source={source}
              page={current}
            />
            <div className="proof-edit">
              <div className="row spread wrap">
                <strong>{kinds[current.kind]}</strong>
                {current.confidence !== undefined && (
                  <small>OCR 置信度 {current.confidence} / 100</small>
                )}
              </div>
              {current.error && <p className="book-error">{current.error}</p>}
              {current.confidence !== undefined && current.confidence < 80 && !current.error && (
                <p className="book-error">识别把握较低，请逐行对照原页。</p>
              )}
              {current.kind === 'scan' && /[\u3400-\u9fff]/u.test(current.text) && (
                <p className="small-text muted">
                  请逐字核对中文。字间空格和形近字可能影响词义提示，即使识别置信度很高也会有误读。
                </p>
              )}
              <ProofWarnings text={current.text} editor={editor} />
              <textarea
                ref={editor}
                aria-label="本页校对稿"
                rows={11}
                spellCheck={false}
                maxLength={Math.min(
                  maxPageLength,
                  maxBookLength -
                    drafts.reduce((n, d) => n + d.text.length, 0) +
                    current.text.length,
                )}
                autoComplete="off"
                value={current.text}
                onChange={(ev) =>
                  change(current.number, {
                    text: ev.target.value,
                    kind: 'manual',
                    state: 'check',
                    confidence: undefined,
                    error: undefined,
                  })
                }
                placeholder="这里可以手动补录。请核对字母、数字、否定词、段落和栏序。"
              />
              <p className="small-text muted">
                检查拼写、数字和段落顺序。可去掉页眉页脚，修改后需重新确认。
              </p>
              <div className="row wrap">
                <button
                  className="button primary"
                  disabled={!current.text.trim() || current.state === 'accepted'}
                  onClick={() => accept(true)}
                >
                  <Check size={16} />
                  {current.state === 'accepted' ? '本页已校对' : '已核对本页'}
                </button>
                {current.state === 'excluded' ? (
                  <button
                    className="text-button"
                    onClick={() =>
                      change(current.number, { state: current.text ? 'check' : 'waiting' })
                    }
                  >
                    恢复本页
                  </button>
                ) : (
                  <button className="text-button" onClick={() => accept(false)}>
                    跳过本页
                  </button>
                )}
              </div>
            </div>
          </div>
          {source.type !== 'text' && (
            <div className="row wrap proof-tools">
              <button
                type="button"
                className="text-button"
                onClick={() =>
                  change(current.number, {
                    angle: ((current.angle || 0) + 90) % 360,
                    state: 'check',
                  })
                }
              >
                <RotateCw size={15} />
                旋转原页
              </button>
              {languageField}
              <button
                className="button ghost"
                onClick={() =>
                  current.text && !replacing ? setReplacing(true) : void run([current], true)
                }
              >
                {replacing ? '确认替换本页校对稿' : '重新识别本页'}
              </button>
              {replacing && (
                <button className="text-button" onClick={() => setReplacing(false)}>
                  取消替换
                </button>
              )}
            </div>
          )}
          {pending.length > 0 && (
            <div className="row wrap proof-tools">
              <button className="button ghost" onClick={() => void run(pending)}>
                继续读取剩余 {pending.length} 页
              </button>
              {drafts.some((p) => p.state === 'accepted' || p.state === 'check') && (
                <button
                  className="text-button"
                  onClick={() => {
                    if (
                      !window.confirm(
                        '仅跳过尚未识别的 ' +
                          pending.length +
                          ' 页？已读取的内容将保留，可在生成前逐页恢复。',
                      )
                    )
                      return;
                    setDrafts((prev) =>
                      prev.map((p) => (p.state === 'waiting' ? { ...p, state: 'excluded' } : p)),
                    );
                    showPage(
                      Math.max(
                        0,
                        drafts.findIndex((p) => p.state === 'check'),
                      ),
                    );
                  }}
                >
                  只学习已读取的部分
                </button>
              )}
            </div>
          )}
          <div className="book-privacy proof-copy">
            <button
              className="text-button"
              type="button"
              disabled={copying}
              onClick={() => void proof()}
            >
              <Download size={15} />
              导出校对进度
            </button>
            备份含未校对的文字，不含原图。下次选回同一份原书即可接着校对。
          </div>
          <div id="course-summary" tabIndex={-1} className="card book-block course-summary">
            <p className="eyebrow">03 · 生成课程</p>
            <h3>
              已校对 {reviewed} / {drafts.length} 页 · 跳过 {skipped} 页
            </h3>
            {flagged.length > 0 && (
              <div className="proof-warnings" role="status">
                {flagged.length}{' '}
                页仍有疑似误读，含竖线等异常符号的句子可能不会出题。请按原书核对，确有这些符号可以保留。
                <div className="row wrap">
                  {flagged.slice(0, 6).map((p) => (
                    <button
                      className="text-button"
                      type="button"
                      key={p.number}
                      onClick={() => showPage(drafts.findIndex((d) => d.number === p.number))}
                    >
                      复查第 {p.number} 页
                    </button>
                  ))}
                </div>
              </div>
            )}
            {ready.length > 0 ? (
              analyses.length > 0 ? (
                <p>
                  {chapterCount ? chapterCount + ' 个章节标题 · ' : ''}
                  {pageCount} 页有可练原句，可练 {analyses.length} 处。其他内容保留在校对稿中。
                </p>
              ) : (
                <p role="alert">未找到可练习的英文。请检查分行和识别结果，或补录原书英文句子。</p>
              )
            ) : (
              <p>
                每页需校对或跳过，至少保留一页，合计不超过 300 万字符。不会把未校对的内容加入课程。
              </p>
            )}
            {analyses.length > 0 && (
              <label>
                书名
                <input
                  spellCheck={false}
                  value={title}
                  maxLength={120}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
            )}
            <label className="check-field">
              <input type="checkbox" checked={save} onChange={(ev) => setSave(ev.target.checked)} />
              保存校对稿和进度到本机书架
            </label>
            <p className="muted small-text">
              {save
                ? '书架只在此浏览器可用，内容未加密，可单独导出或删除。'
                : '默认只在本页学习，离开前可选择保存或导出。'}
            </p>
            <button
              className="button primary"
              disabled={!analyses.length || !title.trim()}
              onClick={() => {
                onCreate(
                  {
                    version: currentEdition,
                    id: crypto.randomUUID(),
                    title: title.trim(),
                    pages: ready,
                    records: {},
                    current: analyses[0].id,
                    updated: Date.now(),
                  },
                  save,
                );
              }}
            >
              用校对稿生成课程 <ArrowRight size={16} />
            </button>
          </div>
        </>
      )}
    </section>
  );
}
