/**
 * Kleiner, sicherer Markdown-Leser für Lernmaterial (README, Abschnitt 5 „Material“).
 * Bewusst nur ein Ausschnitt: Überschriften, Absätze, Listen, Zitate, Trennlinien, Code,
 * fett, kursiv und Links. Kein HTML, Links nur mit http(s): Texte von Lehrkräften können
 * so nie Skripte oder fremde Inhalte in die App bringen.
 */
export type Inline = { text: string; bold?: boolean; italic?: boolean; code?: boolean; href?: string };
export type Block =
  | { type: 'heading'; level: 1 | 2 | 3; content: Inline[] }
  | { type: 'paragraph'; content: Inline[] }
  | { type: 'list'; ordered: boolean; items: Inline[][] }
  | { type: 'quote'; content: Inline[] }
  | { type: 'code'; text: string }
  | { type: 'rule' };

const INLINE = /\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)|\*([^*\s][^*]*)\*|_([^_\s][^_]*)_/g;

export const isSafeHref = (href: string) => /^https?:\/\/[^\s]+$/i.test(href);

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const m of text.matchAll(INLINE)) {
    const index = m.index ?? 0;
    if (index > last) out.push({ text: text.slice(last, index) });
    if (m[1] !== undefined) out.push({ text: m[1], bold: true });
    else if (m[2] !== undefined) out.push({ text: m[2], code: true });
    else if (m[3] !== undefined && m[4] !== undefined) out.push(isSafeHref(m[4]) ? { text: m[3], href: m[4] } : { text: m[3] });
    else if (m[5] !== undefined) out.push({ text: m[5], italic: true });
    else if (m[6] !== undefined) out.push({ text: m[6], italic: true });
    last = index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

export function parseMarkdown(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length) blocks.push({ type: 'paragraph', content: parseInline(paragraph.join(' ')) });
    paragraph = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';
    const trimmed = line.trim();
    if (!trimmed) {
      flush();
      continue;
    }
    if (trimmed.startsWith('```')) {
      flush();
      const code: string[] = [];
      while (++i < lines.length && !(lines[i] ?? '').trim().startsWith('```')) code.push(lines[i] ?? '');
      blocks.push({ type: 'code', text: code.join('\n') });
      continue;
    }
    const heading = /^(#{1,3})\s+(.*)$/.exec(trimmed);
    if (heading) {
      flush();
      blocks.push({ type: 'heading', level: heading[1]!.length as 1 | 2 | 3, content: parseInline(heading[2]!) });
      continue;
    }
    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      flush();
      blocks.push({ type: 'rule' });
      continue;
    }
    if (trimmed.startsWith('>')) {
      flush();
      const quote = [trimmed.replace(/^>\s?/, '')];
      while (i + 1 < lines.length && (lines[i + 1] ?? '').trim().startsWith('>')) quote.push((lines[++i] ?? '').trim().replace(/^>\s?/, ''));
      blocks.push({ type: 'quote', content: parseInline(quote.join(' ')) });
      continue;
    }
    const bullet = /^[-*]\s+(.*)$/.exec(trimmed);
    const numbered = /^\d+[.)]\s+(.*)$/.exec(trimmed);
    if (bullet || numbered) {
      flush();
      const ordered = !!numbered;
      const pattern = ordered ? /^\d+[.)]\s+(.*)$/ : /^[-*]\s+(.*)$/;
      const items: Inline[][] = [parseInline((bullet ?? numbered)![1]!)];
      while (i + 1 < lines.length) {
        const next = pattern.exec((lines[i + 1] ?? '').trim());
        if (!next) break;
        items.push(parseInline(next[1]!));
        i++;
      }
      blocks.push({ type: 'list', ordered, items });
      continue;
    }
    paragraph.push(trimmed);
  }
  flush();
  return blocks;
}

/** Kurzfassung ohne Formatierung, z. B. für Vorschauen in Listen. */
export function plainText(source: string, max = 160): string {
  const text = parseMarkdown(source)
    .map((b) => (b.type === 'list' ? b.items.map((i) => i.map((x) => x.text).join('')).join(', ') : b.type === 'code' ? b.text : b.type === 'rule' ? '' : b.content.map((x) => x.text).join('')))
    .filter(Boolean)
    .join(' ');
  return text.length <= max ? text : text.slice(0, max - 1).trimEnd() + '…';
}

export type Format = 'bold' | 'italic' | 'heading' | 'list' | 'ordered' | 'quote' | 'link';
export type Selection = { start: number; end: number };

/**
 * Werkzeugleiste des Editors: formatiert die Auswahl (oder fügt einen Platzhalter ein) und gibt
 * Text und neue Auswahl zurück. Reine Funktion, damit sie ohne Oberfläche getestet werden kann.
 */
export function applyFormat(text: string, sel: Selection, format: Format): { text: string; selection: Selection } {
  const start = Math.max(0, Math.min(sel.start, sel.end, text.length));
  const end = Math.min(text.length, Math.max(sel.start, sel.end));
  const chosen = text.slice(start, end);
  const wrap = (before: string, after: string, placeholder: string) => {
    const inner = chosen || placeholder;
    const next = text.slice(0, start) + before + inner + after + text.slice(end);
    return { text: next, selection: { start: start + before.length, end: start + before.length + inner.length } };
  };
  switch (format) {
    case 'bold':
      return wrap('**', '**', 'fett');
    case 'italic':
      return wrap('*', '*', 'kursiv');
    case 'link':
      return chosen
        ? { text: text.slice(0, start) + `[${chosen}](https://)` + text.slice(end), selection: { start: start + chosen.length + 3, end: start + chosen.length + 11 } }
        : wrap('[', '](https://)', 'Linktext');
    default: {
      // Zeilenformate: am Anfang jeder ausgewählten Zeile einfügen.
      const lineStart = text.lastIndexOf('\n', start - 1) + 1;
      const block = text.slice(lineStart, end);
      const prefix = (n: number) => (format === 'heading' ? '## ' : format === 'list' ? '- ' : format === 'ordered' ? `${n + 1}. ` : '> ');
      const lines = (block || '').split('\n');
      const formatted = lines.map((l, n) => prefix(n) + l).join('\n');
      const next = text.slice(0, lineStart) + formatted + text.slice(end);
      return { text: next, selection: { start: lineStart + formatted.length, end: lineStart + formatted.length } };
    }
  }
}
