import type { TextStyle } from 'react-native';

/** Script text, understood for reading aloud: the Markdown the AI writes becomes headings, bullets and bold. */
export interface Span { text: string; bold?: boolean; italic?: boolean }
export interface Block { kind: 'heading' | 'text' | 'bullet' | 'rule'; spans: Span[]; /** An empty line came before. */ gap: boolean }

const INDIC = /[\u0900-\u0DFF]/;
export const isIndic = (text: string) => INDIC.test(text);

function spansOf(line: string): Span[] {
  return line
    .split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/)
    .filter(Boolean)
    .map(part =>
      part.startsWith('**') && part.endsWith('**') && part.length > 4 ? { text: part.slice(2, -2), bold: true }
      : part.startsWith('*') && part.endsWith('*') && part.length > 2 && part[1] !== '*' ? { text: part.slice(1, -1), italic: true }
      : { text: part });
}

export function parseScript(notes: string): Block[] {
  const blocks: Block[] = [];
  let gap = false;
  for (const raw of notes.split('\n')) {
    const line = raw.trim();
    if (!line) { gap = blocks.length > 0; continue; }
    const heading = /^#{1,6}\s+(.*)$/.exec(line);
    const bullet = /^[-*•]\s+(.*)$/.exec(line);
    if (/^([-*_])\1{2,}$/.test(line)) blocks.push({ kind: 'rule', spans: [], gap });
    else if (heading) blocks.push({ kind: 'heading', spans: spansOf(heading[1].replace(/\*\*/g, '')), gap });
    else if (bullet) blocks.push({ kind: 'bullet', spans: spansOf(bullet[1]), gap });
    else blocks.push({ kind: 'text', spans: spansOf(line), gap });
    gap = false;
  }
  return blocks;
}

export const plainText = (blocks: Block[]) => blocks.map(b => b.spans.map(s => s.text).join('')).filter(Boolean).join('\n');

/** The first lines, for a list. Long scripts are cut before parsing so lists stay quick. */
export const excerpt = (notes: string) => parseScript(notes.slice(0, 600)).filter(b => b.kind !== 'heading' && b.kind !== 'rule').map(b => b.spans.map(s => s.text).join('')).join(' ');

export function countWords(text: string) {
  return text.match(/\S+/g)?.length ?? 0;
}

/** Seconds to say it out loud. Tamil and other Indian languages pack more into each word. */
export function spokenSeconds(notes: string) {
  const spoken = parseScript(notes).filter(b => b.kind === 'text' || b.kind === 'bullet').map(b => b.spans.map(s => s.text).join('')).join(' ');
  return Math.round((countWords(spoken) / (isIndic(spoken) ? 110 : 150)) * 60);
}

export function durationLabel(seconds: number) {
  if (seconds < 60) return `${seconds} sec`;
  const rest = seconds % 60;
  return `${Math.floor(seconds / 60)} min${rest ? ` ${rest} sec` : ''}`;
}

/**
 * Reading type. Literata has no Indian scripts, so that text uses the phone's own font throughout,
 * with more room between lines for its taller letters.
 */
export function readingType(text: string, size: number, { bold, italic, sans, spacing = 1 }: { bold?: boolean; italic?: boolean; sans?: boolean; spacing?: number } = {}): TextStyle {
  const indic = isIndic(text);
  const lineHeight = Math.round(size * (indic ? 1.75 : bold && size > 20 ? 1.28 : 1.58) * spacing);
  if (indic) return { fontSize: Math.round(size * 0.94), lineHeight, fontWeight: bold ? '700' : '400', fontStyle: italic ? 'italic' : 'normal' };
  if (sans) return { fontSize: size, lineHeight, fontFamily: bold ? 'Inter_600SemiBold' : 'Inter_400Regular', fontStyle: italic ? 'italic' : 'normal' };
  return { fontSize: size, lineHeight, fontFamily: bold ? 'Literata_600SemiBold' : italic ? 'Literata_400Regular_Italic' : 'Literata_400Regular' };
}
