import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { freshKnowledge, type KnowledgeState } from '../knowledge-learning';
import { wordPattern } from '../english-words';
import { deferredPage } from './RetryBoundary';
const Context = createContext<{
  state: KnowledgeState;
  update: (value: KnowledgeState) => void;
  open: (trigger: HTMLElement, text: string, context: string, zh?: string, offset?: number) => void;
}>({ state: freshKnowledge(), update: () => {}, open: () => {} });
export const useKnowledge = () => useContext(Context);

export type WordSelection = { text: string; context: string; zh: string; offset?: number };
const DictionaryEntry = deferredPage(
  '词义',
  'components/DictionaryEntry',
  () => import('./DictionaryEntry'),
  'DictionaryEntry',
);

export function KnowledgeProvider({
  state,
  update,
  children,
}: {
  state: KnowledgeState;
  update: (s: KnowledgeState) => void;
  children: ReactNode;
}) {
  const [selected, setSelected] = useState<WordSelection | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!selected) return;
    dialog.current?.showModal();
    dialog.current?.scrollTo(0, 0);
  }, [selected]);
  const close = () => {
    dialog.current?.close();
    setSelected(null);
    if (returnFocus.current?.isConnected) returnFocus.current.focus({ preventScroll: true });
  };
  return (
    <Context.Provider
      value={{
        state,
        update,
        open: (trigger, text, context, zh = '', offset) => {
          // Pointer clicks need not focus buttons in WebKit. Keep the exact
          // invoker even when navigating to a phrase inside the dialog.
          if (!selected) returnFocus.current = trigger;
          setSelected({ text: text.slice(0, 1500), context: context.slice(0, 1500), zh, offset });
        },
      }}
    >
      {children}
      {selected && (
        <dialog
          ref={dialog}
          aria-labelledby="dictionary-term"
          className="dictionary-dialog"
          onCancel={close}
          onClick={(e) => {
            if (e.target === e.currentTarget) close();
          }}
        >
          <article>
            <div className="row spread">
              <p className="eyebrow">LEARN IT IN CONTEXT</p>
              <button className="text-button" onClick={close}>
                关闭词典
              </button>
            </div>
            <h2 id="dictionary-term" lang="en">
              {selected.text}
            </h2>
            <DictionaryEntry selected={selected} returnHome={close} />
          </article>
        </dialog>
      )}
    </Context.Provider>
  );
}
export function LearningText({ text, zh = '' }: { text: string; zh?: string }) {
  const { open } = useKnowledge();
  const parts = text.split(new RegExp('(' + wordPattern.source + ')', 'gi'));
  const positions = [...text.matchAll(wordPattern)];
  return (
    <span
      className="learning-text"
      lang="en"
      onMouseUp={(ev) => {
        const selection = window.getSelection();
        const chosen = selection?.toString().trim();
        if (
          chosen &&
          chosen.length > 2 &&
          chosen.length < 160 &&
          ev.currentTarget.contains(selection?.anchorNode ?? null) &&
          ev.currentTarget.contains(selection?.focusNode ?? null)
        )
          open(
            ev.currentTarget.querySelector<HTMLButtonElement>('.sentence-lookup') ||
              ev.currentTarget,
            chosen,
            text,
            zh,
          );
      }}
    >
      {parts.map((part, i) =>
        /^[a-zà-öø-ÿ]/i.test(part) ? (
          <button
            className="word-token"
            type="button"
            key={i}
            aria-label={`查词 ${part}`}
            onClick={(ev) => {
              if (ev.detail && window.getSelection()?.toString().trim()) return;
              open(ev.currentTarget, part, text, zh, positions[(i - 1) / 2]?.index);
            }}
          >
            {part}
          </button>
        ) : (
          part
        ),
      )}
      <button
        className="sentence-lookup"
        type="button"
        aria-label={`查看整句 ${text}`}
        onClick={(ev) => open(ev.currentTarget, text, text, zh)}
      >
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M3 9L9 3M3 3h6v6" fill="none" stroke="currentColor" />
        </svg>
      </button>
    </span>
  );
}
