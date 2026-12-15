import { groupSubmissions, NO_CIRCLE_LABEL } from '../submissionGroups';

const sub = (id: string, circleId: string | null, circleName: string | null, status: 'AwaitingReview' | 'Graded' = 'Graded') => ({ id, circleId, circleName, status });

describe('groupSubmissions', () => {
  it('gruppiert nach Kreis, alphabetisch, ohne Kreis zuletzt, und zählt offene Bewertungen', () => {
    const groups = groupSubmissions([
      sub('1', null, null, 'AwaitingReview'),
      sub('2', 's', 'Schwesternkreis'),
      sub('3', 'b', 'Brüderkreis', 'AwaitingReview'),
      sub('4', 's', 'Schwesternkreis', 'AwaitingReview'),
    ]);
    expect(groups.map((g) => g.label)).toEqual(['Brüderkreis', 'Schwesternkreis', NO_CIRCLE_LABEL]);
    expect(groups[1]!.items.map((s) => s.id)).toEqual(['2', '4']);
    expect(groups.map((g) => g.awaiting)).toEqual([1, 1, 1]);
  });

  it('liefert für eine leere Liste keine Gruppen', () => {
    expect(groupSubmissions([])).toEqual([]);
  });
});
