import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, Eye, Lightbulb, RotateCcw, Undo2 } from 'lucide-react';
import { optionOrder } from '../option-order';
import { initials } from '../recall';
import {
  chunksOf,
  gapText,
  nextEvidence,
  quote,
  sameQuote,
  subjectWords,
  type Evidence,
  type SourcePage,
  type StudyItem,
} from './course';
import {
  firstDifference,
  recommendedFocus,
  nearbyWords,
  references,
  scrambled,
  type Neighbor,
} from './exercises';
import { bookFrame, dialogueCue, readingCues, retellingChecks, rowNote } from './guidance';

const labels = ['观察原文', '回想关键词', '还原句子', '试着转述', '本次记录'];
const outcomes = {
  original: '独立还原',
  supported: '借助后还原',
  self: '转述自评',
  again: '稍后重练',
};
export function BookPractice({
  item,
  page,
  pages,
  record,
  pool,
  save,
  back,
  next,
  hasNext,
}: {
  item: StudyItem;
  page: SourcePage;
  pages: SourcePage[];
  record?: Evidence;
  pool: Neighbor[];
  save: (e: Evidence) => void;
  back: () => void;
  next: () => void;
  hasNext: boolean;
}) {
  const [phase, setPhase] = useState(0);
  const [sourceShown, showSource] = useState(false);
  const [examples, showExamples] = useState<ReturnType<typeof references>>();
  const [typed, setTyped] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [wordHint, setWordHint] = useState<'initial' | 'compare' | 'show'>();
  const [compared, setCompared] = useState(false);
  const [rebuild, setRebuild] = useState('');
  const [tiles, setTiles] = useState(false);
  const [framed, setFramed] = useState(false);
  const [positions, setPositions] = useState<number[]>([]);
  const [message, notify] = useState('');
  const [checked, setChecked] = useState(false);
  const [version, setVersion] = useState('');
  const [promptLevel, promptMore] = useState(0);
  const [compare, setCompare] = useState(false);
  const [outcome, setOutcome] = useState<Evidence>();
  const [round] = useState(record?.completed || 0);
  const heading = useRef<HTMLHeadingElement>(null);
  const line = quote(page.text, item.line);
  const spans = useMemo(() => subjectWords(line), [line]);
  const [focus, setFocus] = useState(() => {
    if (record) return record.focus;
    const requested = recommendedFocus(pool, line);
    return Math.max(
      0,
      spans.findIndex((s) => s.start === requested.start),
    );
  });
  const target = quote(line, spans[focus]);
  const cues = useMemo(() => readingCues(line), [line]);
  const turn = useMemo(() => dialogueCue(page.text, item.line), [page.text, item.line]);
  const frame = bookFrame(line, spans[focus]);
  const note = useMemo(() => rowNote(page.text, item.line), [page.text, item.line]);
  const peers = useMemo(
    () => nearbyWords(pool, target, line, item.page),
    [pool, target, line, item.page],
  );
  const options = optionOrder(
    [target, ...peers.map((w) => w.term)],
    item.id + '/' + round,
    'book-words',
  );
  const chunks = useMemo(() => chunksOf(line), [line]);
  const order = useMemo(() => scrambled(chunks, item.id + '/' + round), [chunks, item.id, round]);
  const single = spans.length === 1 && chunks.length === 1;
  const sentence = tiles ? positions.map((i) => chunks[i]).join(' ') : rebuild;
  function help() {
    if (!record?.pending) save({ ...record, focus, pending: true });
  }
  function move(n: number) {
    showSource(false);
    setPhase(n);
    notify('');
  }
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.closest('.book-practice')?.scrollIntoView({ block: 'start' });
  }, [phase]);
  function finish(result: NonNullable<Evidence['result']>) {
    const evidence = nextEvidence({ ...record, focus }, result);
    save(evidence);
    setOutcome(evidence);
    move(4);
  }
  function checkWord() {
    if (!typed.trim()) return;
    if (sameQuote(typed, target)) {
      setUnlocked(true);
      notify(
        single ? '与原词一致。想一想这个词在书中的意思。' : '与原文一致。把它放回整句，再读一遍。',
      );
    } else {
      help();
      const peer = peers.find((p) => sameQuote(typed, p.term));
      notify(
        peer
          ? '这个词在第 ' +
              peer.page +
              (peer.line === peer.term ? ' 页的另一条词目里。' : ' 页的另一句里。') +
              '请按刚读过的原文再试。'
          : '和校对稿的写法不同。检查词尾、缩写或单复数，可以查看提示。',
      );
    }
  }
  function checkSentence() {
    if (!sentence.trim()) return;
    if (sameQuote(sentence, line)) {
      setChecked(true);
      notify('整句与校对稿一致。');
    } else {
      help();
      const position = firstDifference(sentence, line);
      notify(
        position
          ? '从第 ' + position + ' 个词开始有差别。再看语序、数字或否定词。'
          : '请再检查原句中的标点、空格和缩写。',
      );
    }
  }
  return (
    <section className="book-practice">
      <div className="row spread wrap book-top">
        <button className="text-button" onClick={back}>
          <ChevronLeft size={16} />
          返回课程目录
        </button>
        <span className="tag">原文依据 · 第 {item.page} 页</span>
      </div>
      <ol className="book-steps" aria-label="书本练习步骤">
        {labels.map((label, n) =>
          chunks.length === 1 && n === 2 ? null : (
            <li
              key={n}
              aria-current={n === phase ? 'step' : undefined}
              className={n < phase ? 'done' : ''}
            >
              {n + 1 - Number(chunks.length === 1 && n > 2)} ·{' '}
              {single && n === 1 ? '回想单词' : label}
            </li>
          ),
        )}
      </ol>
      <article className="card book-block practice-sheet">
        <div className="row spread wrap">
          <h2 ref={heading} tabIndex={-1}>
            {
              [
                '先读懂这段话',
                single ? '刚才读到的是哪个词？' : '刚才那句话，少了什么？',
                '把刚才的原句连起来',
                '合上书，试着说一遍',
                single ? '这个词，练完了' : '这一句，练完了',
              ][phase]
            }
          </h2>
          {phase !== 4 && (
            <button
              className="text-button"
              aria-expanded={sourceShown}
              onClick={() => {
                if (!sourceShown && phase > 0) help();
                showSource(!sourceShown);
              }}
            >
              <Eye size={16} />
              {sourceShown ? '收起原页' : phase === 0 ? '查看整页' : '回看原页（计为提示）'}
            </button>
          )}
        </div>
        {sourceShown && (
          <div className="book-page-text" tabIndex={0}>
            {page.text.slice(0, item.line.start)}
            <mark>{line}</mark>
            {page.text.slice(item.line.end)}
          </div>
        )}
        {phase === 0 && (
          <>
            <p className="muted">读一遍上下文。高亮处是本次要练的原文。</p>
            <blockquote className="book-page-text">
              {page.text.slice(item.start, item.line.start)}
              <mark>{line}</mark>
              {page.text.slice(item.line.end, item.end)}
            </blockquote>
            {cues.length > 0 && (
              <div className="reading-cues">
                <strong>阅读提示</strong>
                {cues.map((c) => (
                  <p key={c.label}>
                    <span lang="en">{c.excerpt}</span>
                    {c.prompt}
                  </p>
                ))}
              </div>
            )}
            {!single && (
              <>
                <h3>选一个想记住的词</h3>
                <div className="book-chips" role="group" aria-label="选择回想词">
                  {spans.map((s, i) => (
                    <button
                      key={s.start}
                      aria-pressed={focus === i}
                      onClick={() => {
                        showExamples(undefined);
                        setFocus(i);
                        save({ ...record, focus: i });
                      }}
                      lang="en"
                    >
                      {quote(line, s)}
                    </button>
                  ))}
                </div>
                <p className="small-text muted">
                  可直接沿用推荐词。下一步会把这个词遮住，先独立回想。
                </p>
              </>
            )}
            <div className="book-references">
              <button
                type="button"
                className="text-button"
                aria-expanded={!!examples}
                onClick={() => showExamples(examples ? undefined : references(pages, target, item))}
              >
                {examples ? '收起书中摘录' : '在本书中找用法'} · <span lang="en">{target}</span>
              </button>
              {examples && (
                <div role="status">
                  <p className="muted small-text">
                    {examples.length
                      ? '以下是含这个词的原文摘录，最多 4 处。请结合上下文理解。'
                      : '校对稿中没找到其他相同写法。可以回到目录搜索词根或短语。'}
                  </p>
                  {examples.map((r, i) => (
                    <p key={i}>
                      <small>第 {r.page} 页</small> · {r.before}
                      <mark>{r.word}</mark>
                      {r.after}
                    </p>
                  ))}
                </div>
              )}
            </div>
            <button className="button primary" onClick={() => move(1)}>
              读懂了，合上原文
              <ArrowRight size={16} />
            </button>
          </>
        )}
        {phase === 1 && (
          <>
            {!unlocked &&
              (note ? (
                <p className="reading-cues">
                  同一行的原文 · <strong>{note}</strong>
                </p>
              ) : spans.length === 1 ? (
                <p className="muted">回想刚才高亮的单词。想不起来可以看首字母。</p>
              ) : null)}
            {(!single || unlocked) && (
              <p className="english book-line" lang="en">
                {unlocked ? line : gapText(line, spans[focus])}
              </p>
            )}
            {!unlocked && (
              <>
                <form
                  onSubmit={(ev) => {
                    ev.preventDefault();
                    checkWord();
                  }}
                >
                  <input
                    aria-label="书中缺少的词"
                    autoCapitalize="off"
                    autoComplete="off"
                    spellCheck="false"
                    value={typed}
                    maxLength={100}
                    placeholder="填入刚才读过的原词"
                    onChange={(ev) => {
                      setTyped(ev.target.value);
                      notify('');
                    }}
                  />
                  <div className="row wrap proof-tools book-word-tools">
                    <button className="button primary" type="submit" disabled={!typed.trim()}>
                      核对原词
                    </button>
                    {wordHint !== 'show' && (
                      <>
                        <button
                          className="text-button"
                          type="button"
                          aria-expanded={wordHint === 'initial'}
                          onClick={() => {
                            help();
                            setWordHint(wordHint === 'initial' ? undefined : 'initial');
                          }}
                        >
                          <Lightbulb size={16} />
                          {wordHint === 'initial' ? '收起首字母' : '看首字母'}
                        </button>
                        {peers.length > 0 && (
                          <button
                            className="text-button"
                            type="button"
                            aria-expanded={wordHint === 'compare'}
                            onClick={() => {
                              help();
                              setCompared(true);
                              setWordHint(wordHint === 'compare' ? undefined : 'compare');
                            }}
                          >
                            {wordHint === 'compare' ? '收起书中词' : '辨析书中词'}
                          </button>
                        )}
                        {wordHint && (
                          <button
                            className="text-button"
                            type="button"
                            onClick={() => {
                              help();
                              setWordHint('show');
                            }}
                          >
                            查看原词
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </form>
                {wordHint === 'initial' && (
                  <p className="note" lang="en">
                    {initials(target)} · {target.length} 个字符
                  </p>
                )}
                {wordHint === 'compare' && (
                  <div className="book-chips" role="group" aria-label="书中词语选项">
                    {options.map((t) => (
                      <button
                        lang="en"
                        key={t}
                        onClick={() => {
                          setTyped(t);
                          notify('');
                        }}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                )}
                {wordHint === 'show' && (
                  <p className="note">
                    第 {item.page} 页原词 · <strong lang="en">{target}</strong>，请自己输入一次。
                  </p>
                )}
              </>
            )}
          </>
        )}
        {phase === 2 && (
          <>
            <p className="muted">先试着自己写。需要帮助时，可借用原句里的词或片段。</p>
            {!checked && (
              <>
                {turn && (
                  <p>
                    接上原书对话，写出 <strong lang="en">{turn.role}</strong> 的原话。
                    <br />
                    <span lang="en">{turn.question}</span>
                  </p>
                )}
                {framed && !tiles && (
                  <div className="reading-cues">
                    <p lang="en">{frame}</p>
                    <small>保留开头和刚才回想的词，每处空白对应一个英文词。</small>
                  </div>
                )}
                {tiles ? (
                  <>
                    <div className="assembled" aria-live="polite" lang="en">
                      {sentence || '…'}
                    </div>
                    <div className="book-chips" role="group" aria-label="原句片段">
                      {order.map((i) => (
                        <button
                          lang="en"
                          key={i}
                          disabled={positions.includes(i)}
                          onClick={() => {
                            setPositions([...positions, i]);
                            notify('');
                          }}
                        >
                          {chunks[i]}
                        </button>
                      ))}
                    </div>
                    <button
                      className="text-button"
                      disabled={!positions.length}
                      onClick={() => {
                        setPositions(positions.slice(0, -1));
                        notify('');
                      }}
                    >
                      <Undo2 size={15} />
                      撤回一段
                    </button>
                  </>
                ) : (
                  <textarea
                    rows={3}
                    lang="en"
                    aria-label="默写书中原句"
                    value={rebuild}
                    maxLength={1100}
                    spellCheck={false}
                    autoComplete="off"
                    onChange={(ev) => {
                      setRebuild(ev.target.value);
                      notify('');
                    }}
                  />
                )}
                <div className="row wrap proof-tools">
                  <button
                    className="button primary"
                    disabled={!sentence.trim()}
                    onClick={checkSentence}
                  >
                    核对原句
                  </button>
                  {frame && !tiles && (
                    <button
                      type="button"
                      className="text-button"
                      aria-expanded={framed}
                      onClick={() => {
                        if (!framed) help();
                        setFramed(!framed);
                      }}
                    >
                      {framed ? '收起句框' : '借用原文句框'}
                    </button>
                  )}
                  <button
                    className="text-button"
                    onClick={() => {
                      help();
                      notify('');
                      setTiles(!tiles);
                    }}
                  >
                    {tiles ? '返回默写' : '用原句片段拼一拼'}
                  </button>
                </div>
              </>
            )}
            {checked && (
              <p lang="en" className="book-line english">
                {line}
              </p>
            )}
          </>
        )}
        {message && (
          <p aria-live="polite" role="status" className="note">
            {message}
          </p>
        )}
        {phase === 1 && unlocked && (
          <>
            {compared && peers.length > 0 && (
              <details>
                <summary>比较另外的词在书里怎样用</summary>
                {peers.map((w) => (
                  <p key={w.term}>
                    第 {w.page} 页 · <strong lang="en">{w.term}</strong>
                    {w.line === w.term ? (
                      w.note ? (
                        <> · {w.note}</>
                      ) : null
                    ) : (
                      <>
                        <br />
                        <span lang="en">{w.line}</span>
                      </>
                    )}
                  </p>
                ))}
              </details>
            )}
            <button className="button primary" onClick={() => move(chunks.length > 1 ? 2 : 3)}>
              {chunks.length > 1 ? '继续还原整句' : '继续转述'}
              <ArrowRight size={16} />
            </button>
          </>
        )}
        {phase === 2 && checked && (
          <button className="button primary" onClick={() => move(3)}>
            继续转述
            <ArrowRight size={16} />
          </button>
        )}
        {phase === 3 && (
          <>
            {turn ? (
              <p>
                换你来扮演 <strong lang="en">{turn.role}</strong>。用自己的话接住书里的这句提问。
                <br />
                <span lang="en" className="english">
                  {turn.question}
                </span>
              </p>
            ) : (
              <p>
                {spans.length === 1
                  ? '说一说这个词在书里的意思，也可以回想它出现的语境。'
                  : '用自己的话复述原意，也可以只说给自己听。保留原文中的事实。'}
              </p>
            )}
            {cues.length > 0 && (
              <p className="muted">转述时留意{cues.map((c) => c.label).join('、')}。</p>
            )}
            {!compare && spans.length > 1 && (
              <div className="retell-hints">
                {promptLevel < (spans.length > 3 ? 2 : 1) && (
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => {
                      help();
                      promptMore(promptLevel + 1);
                    }}
                  >
                    <Lightbulb size={16} />
                    {promptLevel === 0 ? '提示一个关键词' : '借用原句开头'}
                  </button>
                )}
                {!!promptLevel && (
                  <div className="reading-cues" role="status">
                    <p>
                      先围绕 <span lang="en">{target}</span> 说一小句，再补充其他信息。
                    </p>
                    {promptLevel > 1 && (
                      <p>
                        也可以这样开头　<span lang="en">{line.slice(0, spans[1].end)}…</span>
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
            <textarea
              rows={3}
              autoComplete="off"
              spellCheck="false"
              value={version}
              maxLength={1200}
              aria-label="我的转述"
              placeholder="选填，只在这一步显示"
              onChange={(e) => {
                if (compare) help();
                showSource(false);
                setVersion(e.target.value);
                setCompare(false);
              }}
            />
            <button className="button ghost" onClick={() => setCompare(true)}>
              说好了，对照原文
            </button>
            {compare && (
              <div className="quote-response">
                <p className="english book-line" lang="en">
                  {line}
                </p>
                {note && (
                  <p className="reading-cues">
                    同一行的原文 · <strong>{note}</strong>
                  </p>
                )}
                {retellingChecks(line, version).map((t) => (
                  <p key={t} className="proof-warnings">
                    {t}
                  </p>
                ))}
                {cues.map((c) => (
                  <p key={c.label}>
                    <strong lang="en">{c.excerpt}</strong> · {c.prompt}
                  </p>
                ))}
                <p>
                  {single ? '对照原书，核对词义和用法。' : '核对人物、动作、时间、数量和语气。'}
                  自己的表达不按字面判错，系统也不会自动认证语义。
                </p>
                <div className="row wrap">
                  <button className="button primary" onClick={() => finish('self')}>
                    意思一致，记录自评
                  </button>
                  <button className="button ghost" onClick={() => finish('again')}>
                    还不确定，稍后重练
                  </button>
                </div>
              </div>
            )}
            {!compare && (
              <button className="text-button" onClick={() => finish('original')}>
                先记录原文练习，跳过转述
              </button>
            )}
          </>
        )}
        {phase > 0 && phase < 4 && (
          <p className="small-text muted">
            {record?.pending
              ? '已使用帮助或重试，完成后会在 10 分钟内安排再练。'
              : '只核对本书写法。使用提示、拼句或重试均会缩短复习间隔。'}
          </p>
        )}
        {outcome && (
          <>
            <p className="english book-line" lang="en">
              {line}
            </p>
            <h3>
              {outcomes[outcome.result!]}
              {outcome.retold && outcome.result !== 'self' ? ' · 已转述自评' : ''}
            </h3>
            <p>
              下次复习 ·{' '}
              {new Date(outcome.next!).toLocaleString('zh-CN', {
                month: 'long',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </p>
            <div className="row wrap">
              {hasNext && (
                <button className="button primary" onClick={next}>
                  学习下一句 <ArrowRight size={16} />
                </button>
              )}
              <button className="button ghost" onClick={back}>
                <RotateCcw size={15} />
                查看课程进度
              </button>
            </div>
          </>
        )}
      </article>
    </section>
  );
}
