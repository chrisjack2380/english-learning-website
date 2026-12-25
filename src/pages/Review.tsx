import { useEffect, useState } from 'react';
import { ArrowRight, Check, RotateCcw } from 'lucide-react';
import { lessons } from '../content';
import { trackLessons, dueLessons, type LearningState } from '../learning';
import { Exercise } from '../components/Exercise';
import { WordReview } from '../components/WordReview';
import { ResponseReview } from '../components/ResponseReview';
function BookReminder({ onBooks }: { onBooks: () => void }) {
  const [count, setCount] = useState<number>();
  useEffect(() => {
    let active = true,
      reading = false;
    async function refresh() {
      if (!active || reading || document.hidden) return;
      reading = true;
      try {
        const { bookshelf } = await import('../books/library');
        const entries = await bookshelf();
        const now = Date.now();
        if (active)
          setCount(
            entries.length
              ? entries.reduce(
                  (sum, b) =>
                    sum + Object.values(b.records).filter((r) => r.next && r.next <= now).length,
                  0,
                )
              : undefined,
          );
      } catch {
        if (active) setCount(undefined);
      } finally {
        reading = false;
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener('focus', refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  if (count === undefined) return null;
  return (
    <section className="card row spread wrap book-reminder">
      <div>
        <h2>书本复习</h2>
        <p>{count ? count + ' 处原文到期，回到书里再练一次。' : '书架里暂时没有到期的原句。'}</p>
      </div>
      <button className="button ghost" onClick={onBooks}>
        前往本机书架
        <ArrowRight size={16} />
      </button>
    </section>
  );
}
export function ReviewPanel({
  state,
  onReview,
  onBooks,
  onSupport,
  onExit,
}: {
  state: LearningState;
  onReview: (id: string, correct: boolean) => void;
  onBooks: () => void;
  onSupport: (id: string) => void;
  onExit: () => void;
}) {
  const [queue, setQueue] = useState(() => dueLessons(state).map((l) => l.id));
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<boolean[]>([]);
  const [early, setEarly] = useState(false);
  const current = lessons.find((l) => l.id === queue[index]);
  return (
    <section>
      <div className="section-heading">
        <div>
          <p className="eyebrow">MAKE IT STICK</p>
          <h1>温故，才能知新。</h1>
          <p className="muted">先尝试回忆，再查看反馈。答错的知识会更快与你见面。</p>
        </div>
        <span className="round-icon sage">
          <RotateCcw size={26} />
        </span>
      </div>
      <ResponseReview />
      <WordReview />
      <BookReminder onBooks={onBooks} />
      <h2>系统课程复习</h2>
      {current ? (
        <div className="card exercise-card">
          <p className="muted">
            复习 {index + 1} / {queue.length} · {current.skill}
          </p>
          <Exercise
            key={current.id}
            question={current.review}
            supported={state.skills[current.id]?.pendingSupport}
            onSupport={() => onSupport(current.id)}
            review
            onDone={(correct) => {
              onReview(current.id, correct);
              setResults([...results, correct]);
              setIndex(index + 1);
            }}
          />
        </div>
      ) : (
        <div className="card empty-state">
          <span className="round-icon sage">
            <Check size={28} />
          </span>
          <h2>{results.length ? '本轮复习完成' : '今天没有到期的课程'}</h2>
          <p>
            {results.length
              ? `${results.filter(Boolean).length} / ${results.length} 个知识点首次回忆正确。${results.some((x) => !x) ? '借助或重试的知识已安排 10 分钟内再练。' : early ? '未到期的课程保留原复习日期。' : '正确知识的复习间隔已延长。'}`
              : '学完课程后会自动安排复习，你也可以提前巩固。'}
          </p>
          <p className="note">
            首次错题：立即复习；正确课程：次日复习。复习正确后按 1 / 3 / 7 / 14 天延长；复习答错则
            10 分钟后再练。提前巩固答对不会延长间隔。
          </p>
          <button className="button primary" onClick={onExit}>
            回到今日学习
            <ArrowRight size={17} />
          </button>
          {Object.keys(state.skills).length > 0 && (
            <button
              className="button ghost"
              onClick={() => {
                setQueue(
                  trackLessons(state)
                    .filter((l) => state.skills[l.id])
                    .map((l) => l.id),
                );
                setIndex(0);
                setResults([]);
                setEarly(true);
              }}
            >
              提前巩固已学知识
            </button>
          )}
        </div>
      )}
    </section>
  );
}
