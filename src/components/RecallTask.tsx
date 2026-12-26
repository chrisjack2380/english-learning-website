import { useState } from 'react';
import { Lightbulb, ListChecks, Keyboard } from 'lucide-react';
import { contextRecall } from '../context-practice';
import { SentenceFrame } from './SentenceFrame';
import type { KnowledgeEntry } from '../knowledge';
import { gapContrasts, initials, matchingContrast, orderedChoices, sameWording } from '../recall';

export type RecallResult = {
  answer: string;
  correct: boolean;
  selected: boolean;
  detail: string;
};

export function RecallTask({
  entry,
  round,
  confusedWith,
  onSupport,
  onCheck,
  assisted,
  review = false,
  place,
}: {
  entry: KnowledgeEntry;
  round: number;
  confusedWith?: number;
  onSupport: () => void;
  onCheck: (result: RecallResult) => void;
  assisted: boolean;
  review?: boolean;
  place?: string;
}) {
  const [help, setHelp] = useState<'hint' | 'choices'>();
  const hint = help === 'hint';
  const choices = help === 'choices';
  const [typed, setTyped] = useState('');
  const [picked, setPicked] = useState('');
  const [attempt] = useState(round);
  const [focus] = useState(confusedWith);
  const peers = gapContrasts(entry.term, attempt, focus);
  const recall = contextRecall(
    entry,
    peers.map((p) => p.term),
  );
  const answer = choices ? picked : typed;
  function support() {
    if (!assisted) onSupport();
  }
  return (
    <form
      className="recall-task"
      onSubmit={(ev) => {
        ev.preventDefault();
        if (!answer.trim()) return;
        const correct = sameWording(answer, entry.term) || sameWording(answer, recall.form);
        onCheck({ answer, correct, selected: choices, detail: matchingContrast(answer, peers) });
        if (!correct) setPicked('');
      }}
    >
      <p className="muted small-text">
        {place && place + ' · '}
        {recall.prompt}
      </p>
      {recall.clue && <p className="recall-clue">{recall.clue}</p>}
      <p className="english recall-line" lang={recall.whole ? 'zh-CN' : 'en'}>
        {recall.line}
      </p>
      {choices ? (
        <div
          className="guided-options"
          role="group"
          aria-label={review ? '词语复习选项' : '情境回忆选项'}
        >
          {orderedChoices(recall.form, peers, attempt, review ? 'word-review' : 'recall').map(
            (o) => (
              <button
                type="button"
                key={o}
                aria-pressed={picked === o}
                lang="en"
                onClick={() => setPicked(o)}
              >
                {o}
              </button>
            ),
          )}
        </div>
      ) : (
        <label className="recall-field">
          <span className="sr-only">{review ? '独立回忆词语' : '情境回忆作答'}</span>
          <input
            type="text"
            lang="en"
            spellCheck="false"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            maxLength={300}
            value={typed}
            onChange={(ev) => setTyped(ev.target.value)}
            placeholder={recall.whole ? '试着写出这一句…' : '先自己想，写下英文…'}
          />
        </label>
      )}
      <div className="recall-tools">
        <button
          type="button"
          className="text-button"
          aria-expanded={hint}
          onClick={() => {
            if (!hint) support();
            setHelp(hint ? undefined : 'hint');
          }}
        >
          <Lightbulb size={15} />
          {hint ? '收起提示' : '需要一点提示'}
        </button>
        {peers.length > 0 && (
          <button
            type="button"
            className="text-button"
            aria-expanded={choices}
            onClick={() => {
              if (!choices) support();
              setHelp(choices ? undefined : 'choices');
            }}
          >
            {choices ? (
              <>
                <Keyboard size={15} />
                返回填写
              </>
            ) : (
              <>
                <ListChecks size={15} />
                辨析易混项
              </>
            )}
          </button>
        )}
      </div>
      {hint && (
        <div className="phrase-highlight">
          <strong lang="en">{initials(recall.form)}</strong>
          <p>{recall.hint}</p>
        </div>
      )}
      {recall.whole && entry.term.trim().split(/\s+/).length >= 4 && (
        <div hidden={choices}>
          <SentenceFrame
            sample={entry.term}
            draft={typed}
            onSupport={support}
            onUse={setTyped}
            exact
          />
        </div>
      )}
      <button type="submit" className="button primary" disabled={!answer.trim()}>
        {review ? '检查词语回忆' : '理解并继续'}
      </button>
      <p className="muted small-text">
        {assisted
          ? '这题已用过提示或选项，答对后会安排短期巩固。'
          : '需要时可看首字母或辨析相近说法。借助后会安排短期巩固。'}
      </p>
    </form>
  );
}

export function ContrastNotes({
  entry,
  round,
  confusedWith,
  picked,
}: {
  entry: KnowledgeEntry;
  round: number;
  confusedWith?: number;
  picked: string;
}) {
  const peers = gapContrasts(entry.term, round, confusedWith);
  const { form } = contextRecall(entry, []);
  return peers.length ? (
    <div className="contrast-notes">
      <h3>辨一辨</h3>
      <dl className="reading-senses">
        {[{ term: form, meaning: entry.zh }, ...peers].map((p) => (
          <div key={p.term} className={p.term === form ? 'target-contrast' : ''}>
            <dt lang="en">{p.term}</dt>
            <dd>
              {p.meaning}
              {sameWording(picked, p.term) && p.term !== form && <strong> · 你的回答</strong>}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  ) : null;
}
