import { useEffect, useState, useRef } from 'react';
import { dictionaryEntry, glossaryCount, phraseAt, readingHelp } from '../dictionary';
import { knowledgeEntries } from '../knowledge';
import { recordKnowledge, personalWordLimit } from '../knowledge-learning';
import { LearningText, useKnowledge, type WordSelection } from './KnowledgeContext';
import { Speak } from './Speech';
import { analyzeWithModel } from '../ai-training';

type Definition = { pos: string; definition: string };
let cached: Promise<Record<string, Definition[]>> | undefined;
function dictionary() {
  return (cached ||= fetch(`${import.meta.env.BASE_URL}dictionary/wordnet.json`)
    .then((r) => {
      if (!r.ok) throw new Error('词典暂未加载');
      return r.json().then((data) => data.entries);
    })
    .catch((e) => {
      cached = undefined;
      throw e;
    }));
}

export function DictionaryEntry({ selected }: { selected: WordSelection }) {
  const { state, update, open } = useKnowledge();
  const words = state.words || [];
  const saved = words.find((w) => w.term === selected.text);
  const full = words.length >= personalWordLimit;
  const [definitions, setDefinitions] = useState<Definition[]>([]);
  const [status, setStatus] = useState('');
  const [ai, setAI] = useState('');
  const [busy, setBusy] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const [note, setNote] = useState('');
  const { entry, gloss, lemma, word } = dictionaryEntry(selected.text);
  const phrase =
    selected.offset !== undefined ? phraseAt(selected.context, selected.offset) : undefined;
  const parts = !entry && !gloss && /\s/.test(word) ? readingHelp(selected.text) : [];
  useEffect(() => {
    setBusy(false);
    setDefinitions([]);
    setAI('');
    setStatus('');
    setNote(saved?.zh || '');
    let active = true;
    // Course entries already include an English explanation. This WordNet
    // subset has single-word keys only, so a whole sentence cannot match.
    if (!entry && word && !/\s/.test(word)) {
      dictionary()
        .then((d) => {
          if (active) {
            const lookup = (key: string) =>
              Object.hasOwn(d, key) && Array.isArray(d[key]) ? d[key] : undefined;
            setDefinitions(lookup(word) || lookup(lemma) || []);
          }
        })
        .catch(() => {
          if (active) setStatus('英文词典暂未加载，可继续阅读例句。');
        });
    }
    return () => {
      active = false;
      controller.current?.abort();
    };
  }, [selected, word, lemma, entry]);
  return (
    <>
      {' '}
      <Speak text={selected.text} compact />
      {phrase && (
        <div className="phrase-highlight">
          <strong>这几个词连起来看</strong>
          <p>
            <span lang="en">{phrase.phrase}</span> · {phrase.meaning}
          </p>
          {phrase.entry && (
            <button
              type="button"
              className="text-button"
              onClick={(ev) =>
                open(ev.currentTarget, phrase.entry!.term, selected.context, selected.zh)
              }
            >
              查看搭配用法
            </button>
          )}
        </div>
      )}
      {gloss && (
        <>
          <p className="eyebrow">
            常用义
            {word !== lemma && (
              <>
                {' '}
                · 原形 <span lang="en">{lemma}</span>
              </>
            )}
          </p>
          <p className="english">{gloss}</p>
        </>
      )}
      {entry ? (
        <>
          <p className="muted small-text">课程例句中的用法 · 其他语境可能不同</p>
          {entry.term.toLowerCase() !== selected.text.toLowerCase() && (
            <p className="muted">原形：{entry.term}。以下释义、音标和搭配对应原形。</p>
          )}
          <p className="english">{entry.zh}</p>
          <p>{entry.en}</p>
          <p className="muted">{entry.ipa}</p>
          <h3>场景含义与用法</h3>
          <p>{entry.usage}</p>
          <p className="note">{entry.contrast}</p>
          <h3>常见搭配</h3>
          <p lang="en">{entry.collocations.join(' · ')}</p>
          <h3>例句</h3>
          <LearningText text={entry.example} zh={entry.translation} />
          <p>{entry.translation}</p>
          <button
            className="button primary"
            onClick={() =>
              update(
                recordKnowledge(
                  state,
                  entry.id,
                  state.records[entry.id]?.saved ? 'remove' : 'save',
                ),
              )
            }
          >
            {state.records[entry.id]?.saved ? '移出个人词库' : '加入个人词库'}
          </button>
        </>
      ) : (
        <>
          {!gloss &&
            (parts.length ? (
              <>
                <p className="muted">按单词查看常用义，整句意思请结合上下文。</p>
                <dl className="reading-senses">
                  {parts.map((m) => (
                    <div key={m.word}>
                      <dt lang="en">{m.word}</dt>
                      <dd>{m.gloss || m.meaning}</dd>
                    </div>
                  ))}
                </dl>
              </>
            ) : (
              <p>
                本地词典暂未收录这个写法的中文释义。可检查拼写、点选更短的词组，或记下自己的理解。
              </p>
            ))}
          {definitions.map((d, i) => (
            <p key={i} lang="en">
              <strong>{d.pos}</strong> · {d.definition}
            </p>
          ))}
        </>
      )}
      {(!entry || saved) && (
        <>
          <label>
            我的中文笔记
            <input value={note} maxLength={1500} onChange={(e) => setNote(e.target.value)} />
          </label>
          {saved ? (
            <div className="row wrap note-actions">
              <button
                type="button"
                className="button primary"
                disabled={note.trim() === saved.zh}
                onClick={() => {
                  update({
                    ...state,
                    words: words.map((w) => (w === saved ? { ...w, zh: note.trim() } : w)),
                  });
                  setNote(note.trim());
                }}
              >
                更新笔记
              </button>
              <button
                type="button"
                className="text-button"
                onClick={() => {
                  if (!window.confirm('移除这条摘词和对应的个人笔记？')) return;
                  update({ ...state, words: words.filter((w) => w !== saved) });
                  setNote('');
                }}
              >
                移除摘词
              </button>
            </div>
          ) : (
            <>
              {full && (
                <p role="status" className="note">
                  个人摘词已满 {personalWordLimit} 条。请先备份并自行整理，原有笔记已保留。
                </p>
              )}
              <button
                type="button"
                className="button primary"
                disabled={full}
                onClick={() => {
                  if (full) return;
                  const zh = note.trim() || gloss || '';
                  update({
                    ...state,
                    words: [{ term: selected.text, context: selected.context, zh }, ...words],
                  });
                  setNote(zh);
                }}
              >
                加入个人词库
              </button>
            </>
          )}
        </>
      )}
      <h3>当前句子</h3>
      <p lang="en">{selected.context}</p>
      {selected.zh && <p>{selected.zh}</p>}
      <button
        className="button ghost"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          const current = new AbortController();
          controller.current?.abort();
          controller.current = current;
          try {
            const r = await analyzeWithModel(
              selected.text,
              `解释这个词/短语的中英文含义、搭配、场景用法。上下文：${selected.context}`,
              current.signal,
            );
            if (!current.signal.aborted) setAI(`${r.analysis}\n${r.context}\n${r.why}`);
          } catch (e) {
            if (!current.signal.aborted) setStatus(e instanceof Error ? e.message : 'AI 暂不可用');
          } finally {
            if (!current.signal.aborted) setBusy(false);
          }
        }}
      >
        用我的 AI 解释上下文
      </button>
      {ai && (
        <p className="note" role="status">
          AI 建议，需核对：{ai}
        </p>
      )}
      {status && <p role="status">{status}</p>}
      <small>
        本站原创 {knowledgeEntries.length} 个知识单元与 {glossaryCount} 条常用释义。英文补充释义来自
        WordNet 3.0。
        <a
          href={`${import.meta.env.BASE_URL}dictionary/WORDNET-LICENSE.txt`}
          target="_blank"
          rel="noreferrer"
        >
          许可与版权
        </a>
        。未收录不代表该词不存在，不能把整句译文当作单词释义。
      </small>
    </>
  );
}
