import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  LibraryBig,
  RotateCcw,
  Save,
  Search,
} from 'lucide-react';
import { ProofWarnings } from './ProofWarnings';
import {
  correctPage,
  maxPageLength,
  pendingSection,
  quote,
  studyItems,
  type Course,
  type StudyItem,
} from './course';
import { bookPool } from './exercises';
import { BookPractice } from './BookPractice';
import { exportBook } from './library';

export function CourseView({
  course,
  persistent,
  saving,
  close,
  update,
  persist,
  edit,
}: {
  course: Course;
  persistent: boolean;
  saving: boolean;
  edit: (value: boolean) => void;
  close: () => void;
  update: (next: Course) => void;
  persist: () => void;
}) {
  const items = useMemo(
    () => studyItems(course.pages, course.version),
    [course.pages, course.version],
  );
  const lookup = useMemo(() => new Map(course.pages.map((p) => [p.number, p])), [course.pages]);
  const byPage = useMemo(() => {
    const result = new Map<number, StudyItem[]>();
    for (const entry of items) {
      const entries = result.get(entry.page) || [];
      entries.push(entry);
      result.set(entry.page, entries);
    }
    return result;
  }, [items]);
  const pool = useMemo(() => bookPool(course.pages, items), [items, course.pages]);
  const [now, refresh] = useState(() => Date.now());
  const [active, practice] = useState('');
  const { due, unfinished, recommended } = useMemo(
    () => pendingSection(course, items, now),
    [course, items, now],
  );
  const current = items.find((s) => s.id === active);
  const [pageNo, setPage] = useState(
    () => items.find((i) => i.id === course.current)?.page ?? recommended.page,
  );
  const [source, see] = useState(false);
  const [query, search] = useState('');
  const chapters = useMemo(() => {
    const list = new Map<string, StudyItem>();
    for (const i of items) if (i.heading && !list.has(i.heading)) list.set(i.heading, i);
    return [...list.values()];
  }, [items]);
  const hits = useMemo(() => {
    const needle = query.trim().toLowerCase().replace(/\s+/g, ' ');
    return needle
      ? items.filter((i) =>
          quote(lookup.get(i.page)!.text, i.line)
            .toLowerCase()
            .replace(/\s+/g, ' ')
            .includes(needle),
        )
      : [];
  }, [items, lookup, query]);
  const [editing, setEditing] = useState(false);
  const [correction, setCorrection] = useState('');
  const [problem, setProblem] = useState('');
  const editor = useRef<HTMLTextAreaElement>(null);
  const page = lookup.get(pageNo)!;
  const lines = byPage.get(pageNo) || [];
  const pageIndex = course.pages.indexOf(page);
  useEffect(() => {
    const tick = () => refresh(Date.now());
    const timer = window.setInterval(tick, 15000);
    window.addEventListener('focus', tick);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', tick);
    };
  }, []);
  function open(item: StudyItem) {
    setPage(item.page);
    see(false);
    practice(item.id);
    if (course.current !== item.id) update({ ...course, current: item.id });
  }
  function changePage(n: number) {
    setPage(n);
    see(false);
    search('');
  }
  const at = items.findIndex((i) => i.id === active);
  const next = current
    ? due.find((i) => i.id !== active) ||
      items.find((i, n) => n > at && !course.records[i.id]?.completed) ||
      unfinished.find((i) => i.id !== active)
    : undefined;
  const labels = useMemo(() => {
    let group = 0;
    return lines.map((line, i) => (line.start !== lines[i - 1]?.start ? ++group : 0));
  }, [lines]);
  function cancelEdit() {
    setProblem('');
    setEditing(false);
    edit(false);
    setCorrection('');
  }
  return (
    <section>
      <header className="row spread wrap book-top">
        <button className="text-button" onClick={close} disabled={saving || editing}>
          <LibraryBig size={16} />
          我的书架
        </button>
        <div className="row wrap">
          {persistent ? (
            <span className="small-text muted" role="status">
              {saving ? '正在保存…' : '本机已保存'}
            </span>
          ) : (
            <button className="text-button" disabled={saving || editing} onClick={persist}>
              <Save size={15} />
              保存到本机书架
            </button>
          )}
          <button className="text-button" disabled={editing} onClick={() => exportBook(course)}>
            <Download size={15} />
            导出书本备份
          </button>
        </div>
      </header>
      {!persistent && (
        <p className="book-privacy">仅本页学习。书本备份包含完整校对稿与练习进度，请妥善保管。</p>
      )}
      <h1>{course.title}</h1>
      {editing ? (
        <article className="card book-block">
          <h2>重新校对 · 第 {page.number} 页</h2>
          <p>
            请对照手头的原书。本机会更新这一页的练习，保留其他页面和本页未变化且唯一的原句进度。改动或重复的原句需要重练。
          </p>
          <ProofWarnings text={correction} editor={editor} />
          <textarea
            rows={14}
            ref={editor}
            aria-label="修改本页校对稿"
            spellCheck={false}
            maxLength={maxPageLength}
            value={correction}
            onChange={(e) => setCorrection(e.target.value)}
          />
          {problem && (
            <p role="alert" className="book-error">
              {problem}
            </p>
          )}
          <div className="row wrap">
            <button
              className="button primary"
              disabled={saving || correction === page.text || !correction.trim()}
              onClick={() => {
                try {
                  const checked = correctPage(course, page.number, correction);
                  cancelEdit();
                  update(checked);
                } catch (e) {
                  setProblem(e instanceof Error ? e.message : '无法更新校对稿。');
                }
              }}
            >
              已重新核对，更新本页
            </button>
            <button className="text-button" onClick={cancelEdit}>
              取消修改
            </button>
          </div>
        </article>
      ) : current ? (
        <BookPractice
          key={current.id}
          item={current}
          page={lookup.get(current.page)!}
          pages={course.pages}
          record={course.records[current.id]}
          pool={pool}
          save={(value) =>
            update({ ...course, records: { ...course.records, [current.id]: value } })
          }
          back={() => {
            practice('');
            refresh(Date.now());
            window.scrollTo(0, 0);
          }}
          next={() => {
            if (next) open(next);
          }}
          hasNext={!!next}
        />
      ) : (
        <>
          <div className="book-progress">
            <div>
              <div className="eyebrow">按书中顺序 · {course.pages.length} 页校对稿</div>
              <h2>
                已练 {items.length - unfinished.length} / {items.length} 处
              </h2>
              <progress
                value={items.length - unfinished.length}
                max={items.length}
                aria-label="书本课程进度"
              />
              <p>
                {due.length
                  ? due.length + ' 处到期，先回到原文复习。'
                  : unfinished.length
                    ? '下一处 · 第 ' + recommended.page + ' 页 ' + recommended.heading
                    : '已经练完全部原句。可回看任意一页或等到复习时间。'}
              </p>
            </div>
            <button className="button primary" onClick={() => open(recommended)}>
              {due.length
                ? '复习到期原句'
                : items.length === unfinished.length
                  ? '开始第一句'
                  : unfinished.length
                    ? '继续学习'
                    : '再次练习'}
              <ArrowRight size={16} />
            </button>
          </div>
          <div className="row spread wrap book-top">
            <h2>课程目录</h2>
            <button
              className="text-button"
              aria-expanded={source}
              onClick={() => {
                search('');
                see(!source);
              }}
            >
              <BookOpen size={16} />
              {source ? '收起校对稿' : '查看本页校对稿'}
            </button>
          </div>
          <p className="muted small-text">
            只核对原书用词。标题、中文说明和未给出答案的练习保留在校对稿中。原页指文件页序，纯文本按分段编号。
          </p>
          <div className="book-search row wrap">
            <label>
              <Search size={17} />
              <input
                aria-label="搜索全书原句"
                placeholder="搜索全书原句或词组"
                type="search"
                maxLength={120}
                value={query}
                autoComplete="off"
                spellCheck="false"
                onChange={(ev) => search(ev.target.value)}
              />
            </label>
            {chapters.length > 1 && (
              <select
                aria-label="从章节开始练习"
                value=""
                onChange={(ev) => {
                  const item = chapters.find((c) => c.id === ev.target.value);
                  if (item) {
                    search('');
                    open(item);
                  }
                }}
              >
                <option disabled value="">
                  从章节开始练习
                </option>
                {chapters.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.heading} · 第 {i.page} 页
                  </option>
                ))}
              </select>
            )}
          </div>
          {query.trim() && (
            <section className="source-results">
              <div className="row spread wrap">
                <p role="status">
                  可练原句中找到 {hits.length} 处
                  {hits.length > 30 ? '，显示前 30 处，请缩小范围。' : ''}
                </p>
                <button type="button" className="text-button" onClick={() => search('')}>
                  清除搜索
                </button>
              </div>
              {hits.slice(0, 30).map((s) => (
                <button key={s.id} className="study-row" onClick={() => open(s)}>
                  <small>第 {s.page} 页</small>
                  <span lang="en">{quote(lookup.get(s.page)!.text, s.line)}</span>
                  <ChevronRight size={16} />
                </button>
              ))}
            </section>
          )}
          {!query.trim() && (
            <>
              <div className="row wrap page-nav">
                <button
                  className="button ghost"
                  disabled={!pageIndex}
                  onClick={() => changePage(course.pages[pageIndex - 1].number)}
                >
                  <ChevronLeft size={14} />
                  上一页
                </button>
                <select
                  value={pageNo}
                  aria-label="选择学习页"
                  onChange={(e) => changePage(Number(e.target.value))}
                >
                  {course.pages.map((p) => {
                    const entries = byPage.get(p.number) || [];
                    const done = entries.filter((s) => course.records[s.id]?.completed).length;
                    return (
                      <option key={p.number} value={p.number}>
                        第 {p.number} 页 · {entries.length ? done + '/' + entries.length : '阅读'}{' '}
                        {entries[0]?.heading.slice(0, 38)}
                      </option>
                    );
                  })}
                </select>
                <button
                  className="button ghost"
                  disabled={pageIndex === course.pages.length - 1}
                  onClick={() => changePage(course.pages[pageIndex + 1].number)}
                >
                  下一页
                  <ChevronRight size={14} />
                </button>
              </div>
              {(source || !lines.length) && (
                <div className="card book-block book-page-text" tabIndex={0}>
                  {page.text}
                </div>
              )}
              {!lines.length && <p className="note">这页只作阅读，没有可核对的英文原句。</p>}
              {(source || !lines.length) && (
                <button
                  className="text-button"
                  disabled={saving}
                  onClick={() => {
                    setCorrection(page.text);
                    setEditing(true);
                    edit(true);
                    window.scrollTo(0, 0);
                  }}
                >
                  重新校对本页
                </button>
              )}
              {lines.map((line, i) => {
                const r = course.records[line.id];
                return (
                  <div key={line.id}>
                    {labels[i] > 0 && (
                      <h3 className="passage-label">
                        {line.heading || '第 ' + pageNo + ' 页'} · 段落 {labels[i]}
                      </h3>
                    )}
                    <button className="study-row" onClick={() => open(line)}>
                      <span className="study-count">{i + 1}</span>
                      <span>
                        <span lang="en">{quote(page.text, line.line)}</span>
                        <small>
                          {r?.next && r.next <= now
                            ? '已到复习时间'
                            : r?.completed
                              ? (r.result === 'again'
                                  ? '待重练'
                                  : r.result === 'supported'
                                    ? '借助完成'
                                    : r.result === 'self'
                                      ? '转述自评'
                                      : '独立还原') +
                                ' · ' +
                                new Date(r.next!).toLocaleString('zh-CN', {
                                  month: 'numeric',
                                  day: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                }) +
                                ' 复习'
                              : r?.pending
                                ? '继续巩固'
                                : '待练习'}
                        </small>
                      </span>
                      {r?.completed ? <RotateCcw size={16} /> : <ChevronRight size={18} />}
                    </button>
                  </div>
                );
              })}
            </>
          )}
          <details className="book-guidance">
            <summary>练习如何安排？</summary>
            <p>
              先看完整上下文，再回忆一个词、还原原句，最后尝试转述。直接从校对稿取用原文，界面提示由网站提供。单词或短条目会跳过不适用的拼句步骤。
            </p>
            <p>
              独立还原按 1、3、7、14 天复习。借助提示、重试和不确定时 10
              分钟内再练。转述完成依靠自评，次日再练。提前练习不会推迟原复习日期。
            </p>
            <p>
              学习记录仅反映原文练习，不影响系统课程进度。可导出含校对稿的书本备份，原始扫描文件和转述草稿不在其中。
            </p>
          </details>
        </>
      )}
    </section>
  );
}
