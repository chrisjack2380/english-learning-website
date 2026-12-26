import { useCallback, useEffect, useRef, useState } from 'react';
import { BookMarked, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { studyItems, type Course } from '../books/course';
import {
  bookshelf,
  conflict,
  importBook,
  openBook,
  removeBook,
  saveBook,
  type BookRecord,
} from '../books/library';
import { ImportBook } from '../books/ImportBook';
import { CourseView } from '../books/CourseView';
import './books.css';

export function BooksPage({ guard }: { guard: (dirty: boolean) => void }) {
  const [books, setBooks] = useState<BookRecord[]>([]);
  const [course, setCourse] = useState<Course>();
  const [creating, create] = useState(false);
  const [loaded, ready] = useState(false);
  const [error, setError] = useState('');
  const [removing, confirmRemove] = useState('');
  const [persistent, setPersistent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [unsaved, dirty] = useState(false);
  const sequence = useRef(Promise.resolve());
  const revision = useRef<number | undefined>(undefined);
  const savedPages = useRef<Course['pages'] | undefined>(undefined);
  const generation = useRef(0);
  const count = useRef(0);
  const token = useRef(0);
  const reload = useCallback(() => {
    const id = ++generation.current;
    setError('');
    void bookshelf()
      .then((list) => {
        if (generation.current === id) setBooks(list);
      })
      .catch(() => {
        if (generation.current === id) setError('无法使用本机书架。仍可临时学习并导出书本备份。');
      })
      .finally(() => {
        if (generation.current === id) ready(true);
      });
  }, []);
  useEffect(() => {
    reload();
    return () => {
      generation.current++;
    };
  }, [reload]);
  const protect = useCallback(
    (value: boolean) => {
      dirty(value);
      guard(value);
    },
    [guard],
  );
  useEffect(() => {
    if (!unsaved) return;
    const ask = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [unsaved]);
  function close() {
    if (saving) return;
    if (unsaved && !window.confirm('校对稿或进度尚未保存。离开会丢失未保存的内容，确定离开吗？'))
      return;
    protect(false);
    create(false);
    setCourse(undefined);
    setPersistent(false);
    confirmRemove('');
    setError('');
    reload();
    window.scrollTo(0, 0);
  }
  function persist(book: Course) {
    const id = ++token.current;
    setSaving(true);
    setPersistent(true);
    protect(true);
    // Preserve order even when a learner clicks through several steps quickly.
    sequence.current = sequence.current
      .then(async () => {
        const record = await saveBook(
          book,
          count.current,
          revision.current,
          savedPages.current !== book.pages,
        );
        savedPages.current = book.pages;
        revision.current = record.updated;
        if (id === token.current) {
          setError('');
          setSaving(false);
          protect(false);
        }
      })
      .catch((e) => {
        if (id === token.current) {
          setSaving(false);
          setPersistent(false);
          protect(true);
          setError(
            e instanceof Error && e.message === conflict
              ? conflict
              : '本机保存失败。请导出书本备份后再离开。',
          );
        }
      });
  }
  function enter(book: Course, mode: 'local' | 'temp' | 'new') {
    generation.current++;
    revision.current = mode === 'local' ? book.updated : undefined;
    savedPages.current = mode === 'local' ? book.pages : undefined;
    count.current = studyItems(book.pages, book.version).length;
    setError('');
    confirmRemove('');
    setCourse(book);
    create(false);
    setPersistent(mode === 'local');
    protect(mode !== 'local');
    if (mode === 'new') persist(book);
    window.scrollTo(0, 0);
  }
  async function restore(file: File) {
    try {
      if (file.size > 24 * 1024 * 1024) throw Error();
      const book = importBook(JSON.parse(await file.text()));
      if (unsaved && !window.confirm('当前未保存的资料会被关闭，确定导入这份备份吗？')) return;
      enter(book, 'temp');
    } catch {
      setError('无法导入书本备份。请选择本站导出的书本 JSON，原有书架未改动。');
    }
  }
  return (
    <div className="books">
      {error && (
        <div role="alert" className="book-error">
          {error}
        </div>
      )}
      {course ? (
        <CourseView
          key={course.id}
          course={course}
          persistent={persistent}
          saving={saving}
          close={close}
          edit={(value) => protect(!persistent || value)}
          persist={() => persist(course)}
          update={(book) => {
            if (book.pages !== course.pages)
              count.current = studyItems(book.pages, book.version).length;
            const next = { ...book, updated: Math.max(Date.now(), course.updated + 1) };
            setCourse(next);
            if (persistent) persist(next);
          }}
        />
      ) : (
        <>
          <header className="row spread wrap book-top">
            <div>
              <p className="eyebrow">MY READING ROOM</p>
              <h1>书本课程</h1>
            </div>
            {books.length > 0 &&
              (creating ? (
                <button className="text-button" onClick={close}>
                  返回我的书架
                </button>
              ) : (
                <button
                  className="button primary"
                  onClick={() => {
                    setError('');
                    create(true);
                  }}
                >
                  <Plus size={17} />
                  导入新书
                </button>
              ))}
          </header>
          {!loaded ? (
            <p role="status">正在打开本机书架…</p>
          ) : creating || !books.length ? (
            <ImportBook
              guard={protect}
              onOpenBackup={restore}
              onCreate={(book, save) => enter(book, save ? 'new' : 'temp')}
            />
          ) : (
            <>
              <h2>我的书架</h2>
              <p className="small-text muted">
                书稿和进度只在当前浏览器保存。建议在课程内单独导出书本备份。
              </p>
              <div className="shelf">
                {books.map((b) => {
                  const completed = Object.values(b.records).filter((r) => r.completed).length;
                  const due = Object.values(b.records).filter(
                    (r) => r.next && r.next <= Date.now(),
                  ).length;
                  return (
                    <div key={b.id} className="card shelf-row">
                      <button
                        className="shelf-open"
                        onClick={async () => {
                          try {
                            enter(await openBook(b.id), 'local');
                          } catch {
                            setError('暂时无法打开这本书。请刷新书架或导入书本备份。');
                          }
                        }}
                      >
                        <span className="book-spine">
                          <BookMarked size={24} />
                        </span>
                        <span>
                          <strong>{b.title}</strong>
                          <small>
                            {b.size} 页 · 已练 {completed} / {b.total} 处
                            {due ? ' · ' + due + ' 处到期' : ''}
                          </small>
                          <progress
                            value={completed}
                            max={b.total}
                            aria-label={b.title + '学习进度'}
                          />
                        </span>
                        <ChevronRight size={18} />
                      </button>
                      {removing === b.id ? (
                        <div className="remove-confirm">
                          <p>
                            将从本机删除《{b.title}》的校对稿和进度。操作无法撤销，不会删除原文件。
                          </p>
                          <button className="text-button" onClick={() => confirmRemove('')}>
                            保留
                          </button>
                          <button
                            className="button ghost"
                            onClick={async () => {
                              try {
                                await removeBook(b.id, b.updated);
                                confirmRemove('');
                                reload();
                              } catch {
                                setError('书架有变化或删除失败，请刷新后再检查。');
                              }
                            }}
                          >
                            确认删除本机课程
                          </button>
                        </div>
                      ) : (
                        <button
                          className="icon-button"
                          aria-label={'移除 ' + b.title}
                          onClick={() => confirmRemove(b.id)}
                        >
                          <Trash2 size={17} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
