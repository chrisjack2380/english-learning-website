import type { RefObject } from 'react';

// Suspicions only. A vertical line might be a real separator, so a human
// always decides whether anything should change.
export function suspicious(text: string) {
  const flags: { at: number; reason: string; value: string }[] = [];
  for (const match of text.matchAll(
    /[|�\u0000-\u0008]|\b[a-z]+[01][a-z]+\b|\b[0-9]+[oO][0-9]+\b|(?<=^|\s)[l1](?=\s+[a-z])/gm,
  )) {
    flags.push({
      at: match.index,
      value: match[0],
      reason: '第 ' + text.slice(0, match.index).split('\n').length + ' 行 · ' + match[0],
    });
    if (flags.length === 8) break;
  }
  return flags;
}
export function ProofWarnings({
  text,
  editor,
}: {
  text: string;
  editor: RefObject<HTMLTextAreaElement | null>;
}) {
  const flags = suspicious(text);
  if (!flags.length) return null;
  return (
    <div className="proof-warnings">
      <strong>可能有误读，点一下定位</strong>
      <div className="row wrap">
        {flags.map((f) => (
          <button
            type="button"
            className="text-button"
            key={f.at}
            onClick={() => {
              editor.current?.focus();
              editor.current?.setSelectionRange(f.at, f.at + f.value.length);
            }}
          >
            {f.reason}
          </button>
        ))}
      </div>
    </div>
  );
}
