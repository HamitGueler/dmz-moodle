import { applyFormat, parseInline, parseMarkdown, plainText } from '../markdown';

describe('Markdown', () => {
  it('erkennt Überschriften, Listen, Zitate, Code und Trennlinien', () => {
    const blocks = parseMarkdown('# Titel\n\nEin **wichtiger** Satz\nüber zwei Zeilen.\n\n- eins\n- zwei\n\n1. erst\n2. dann\n\n> Zitat\n\n---\n\n```\ncode\n```');
    expect(blocks.map((b) => b.type)).toEqual(['heading', 'paragraph', 'list', 'list', 'quote', 'rule', 'code']);
    expect(blocks[1]).toEqual({ type: 'paragraph', content: [{ text: 'Ein ' }, { text: 'wichtiger', bold: true }, { text: ' Satz über zwei Zeilen.' }] });
    expect(blocks[3]).toMatchObject({ ordered: true, items: [[{ text: 'erst' }], [{ text: 'dann' }]] });
  });

  it('übernimmt nur http(s)-Links', () => {
    expect(parseInline('[Quelle](https://example.org)')).toEqual([{ text: 'Quelle', href: 'https://example.org' }]);
    expect(parseInline('[böse](javascript:alert(1))')[0]).not.toHaveProperty('href');
  });

  it('ignoriert HTML (wird als Text gezeigt)', () => {
    expect(parseMarkdown('<script>alert(1)</script>')).toEqual([{ type: 'paragraph', content: [{ text: '<script>alert(1)</script>' }] }]);
  });

  it('kürzt für Vorschauen', () => {
    expect(plainText('## Kapitel\n\n**fett** und *kursiv*')).toBe('Kapitel fett und kursiv');
  });

  it('Werkzeugleiste formatiert die Auswahl', () => {
    expect(applyFormat('Hallo Welt', { start: 6, end: 10 }, 'bold')).toEqual({ text: 'Hallo **Welt**', selection: { start: 8, end: 12 } });
    expect(applyFormat('', { start: 0, end: 0 }, 'italic').text).toBe('*kursiv*');
    expect(applyFormat('eins\nzwei', { start: 0, end: 9 }, 'list').text).toBe('- eins\n- zwei');
    expect(applyFormat('eins\nzwei', { start: 0, end: 9 }, 'ordered').text).toBe('1. eins\n2. zwei');
    expect(applyFormat('Text', { start: 2, end: 2 }, 'heading').text).toBe('## Text');
    expect(applyFormat('Quelle', { start: 0, end: 6 }, 'link').text).toBe('[Quelle](https://)');
  });
});
