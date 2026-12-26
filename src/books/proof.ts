import { maxBookLength, maxPageLength, maxPages } from './course';
import { type DraftPage, type Source, type ScanLanguage } from './source';
import { downloadJSON } from './library';

type Proof = {
  type: 'little-by-little-proof';
  version: 1;
  title: string;
  source: string;
  pages: DraftPage[];
  index: number;
  language: ScanLanguage;
  force: boolean;
};
const invalid = () => new Error('校对备份格式不正确。请使用“导出校对进度”得到的 JSON 文件。');
export function validateProof(data: unknown, identity: string, count: number): Proof {
  const p = data as Proof;
  if (
    !p ||
    p.type !== 'little-by-little-proof' ||
    p.version !== 1 ||
    typeof p.title !== 'string' ||
    p.title.length > 120 ||
    !Array.isArray(p.pages) ||
    !p.pages.length ||
    p.pages.length > maxPages ||
    !Number.isInteger(p.index) ||
    p.index < 0 ||
    p.index >= p.pages.length ||
    !['eng', 'eng+chi_sim'].includes(p.language) ||
    typeof p.force !== 'boolean'
  )
    throw invalid();
  if (p.source !== identity)
    throw Error('这份校对进度不属于当前原书。请先选回内容和顺序相同的资料。');
  let length = 0;
  const pages = p.pages.map((d, i): DraftPage => {
    if (
      !d ||
      !Number.isInteger(d.number) ||
      d.number < 1 ||
      d.number > count ||
      d.number !== p.pages[0].number + i ||
      !['accepted', 'excluded', 'check', 'waiting'].includes(d.state) ||
      !['pdf', 'scan', 'text', 'manual'].includes(d.kind) ||
      typeof d.text !== 'string' ||
      d.text.length > maxPageLength ||
      (d.state === 'accepted' && !d.text.trim()) ||
      (d.angle !== undefined && ![0, 90, 180, 270].includes(d.angle)) ||
      (d.confidence !== undefined &&
        (!Number.isFinite(d.confidence) || d.confidence < 0 || d.confidence > 100))
    )
      throw invalid();
    length += d.text.length;
    if (length > maxBookLength) throw Error('校对稿超过 300 万字符，请分章处理。');
    return {
      number: d.number,
      kind: d.kind,
      text: d.text,
      state: d.state,
      angle: d.angle,
      confidence: d.confidence,
    };
  });
  return {
    type: p.type,
    version: 1,
    title: p.title,
    source: identity,
    index: p.index,
    language: p.language,
    force: p.force,
    pages,
  };
}
export async function exportProof(
  source: Source,
  draft: Omit<Proof, 'type' | 'version' | 'source'>,
) {
  const identity = await source.identity();
  const data = validateProof(
    { ...draft, type: 'little-by-little-proof', version: 1, source: identity },
    identity,
    source.count,
  );
  downloadJSON('proof', data);
}
export async function restoreProof(source: Source, file: File) {
  if (file.size > 24 * 1024 * 1024) throw invalid();
  let json: unknown;
  try {
    json = JSON.parse(await file.text());
  } catch {
    throw invalid();
  }
  return validateProof(json, await source.identity(), source.count);
}
