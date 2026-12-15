import { countGaps, scoreAnswer, splitPair } from '../scoring';

const opt = (id: string, text: string, isCorrect = true) => ({ id, text, isCorrect });

describe('Bewertung der Fragetypen (spiegelt QuestionScoring.cs)', () => {
  it('Auswahl: alles oder nichts, Text manuell', () => {
    const o = [opt('a', 'A'), opt('b', 'B'), opt('c', 'C', false)];
    expect(scoreAnswer('MultipleChoice', 2, o, ['b', 'a'], null)).toBe(2);
    expect(scoreAnswer('MultipleChoice', 2, o, ['a'], null)).toBe(0);
    expect(scoreAnswer('MultipleChoice', 2, o, ['a', 'b', 'c'], null)).toBe(0);
    expect(scoreAnswer('Text', 3, [], [], 'Antwort')).toBeNull();
    expect(scoreAnswer('Text', 3, [], [], ' ')).toBe(0);
  });

  it('Lückentext: anteilig, ohne Groß/Kleinschreibung, mit Varianten', () => {
    const gaps = [opt('1', 'Fajr|Subh'), opt('2', 'Maghrib'), opt('3', 'Isha'), opt('4', 'Asr')];
    expect(scoreAnswer('Cloze', 8, gaps, [], '["  fajr ","MAGHRIB","Isha","Asr"]')).toBe(8);
    expect(scoreAnswer('Cloze', 8, gaps, [], '["Subh","Maghrib","falsch","x"]')).toBe(4);
    expect(scoreAnswer('Cloze', 8, gaps, [], null)).toBe(0);
    expect(scoreAnswer('Cloze', 8, gaps, [], 'kein json')).toBe(0);
    expect(scoreAnswer('Cloze', 2, [opt('1', 'a|')], [], '[""]')).toBe(0);
  });

  it('Zuordnung: richtige Paare zählen', () => {
    const o = [opt('a', 'Fajr\t2 Rakat'), opt('b', 'Dhuhr\t4 Rakat'), opt('c', 'Maghrib\t3 Rakat')];
    expect(scoreAnswer('Matching', 6, o, [], JSON.stringify({ a: '2 Rakat', b: '3 rakat', c: '3 Rakat' }))).toBe(4);
    expect(scoreAnswer('Matching', 6, o, [], '{}')).toBe(0);
  });

  it('Reihenfolge nur ganz richtig; Kurzantwort bei Treffer voll, sonst Handbewertung', () => {
    const o = [opt('1', 'eins'), opt('2', 'zwei'), opt('3', 'drei')];
    expect(scoreAnswer('Ordering', 3, o, ['1', '2', '3'], null)).toBe(3);
    expect(scoreAnswer('Ordering', 3, o, ['2', '1', '3'], null)).toBe(0);
    expect(scoreAnswer('Ordering', 3, o, [], null)).toBe(0);
    const k = [opt('x', 'Idgham'), opt('y', 'Idgham bi ghunna|Idgham mit Ghunna')];
    expect(scoreAnswer('ShortAnswer', 2, k, [], '  idgham MIT  ghunna ')).toBe(2);
    expect(scoreAnswer('ShortAnswer', 2, k, [], 'Ikhfa')).toBeNull();
    expect(scoreAnswer('ShortAnswer', 2, k, [], '  ')).toBe(0);
  });

  it('Hilfen: Lücken zählen, Paare trennen', () => {
    expect(countGaps('a ___ b ___ c')).toBe(2);
    expect(splitPair('links\trechts')).toEqual({ left: 'links', right: 'rechts' });
    expect(splitPair('nur links')).toBeNull();
    expect(splitPair('\trechts')).toBeNull();
  });
});
