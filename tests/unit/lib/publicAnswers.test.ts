import { describe, expect, it } from 'vitest';
import { filterResponsesForPublic, formatPublicAnswer } from '@/lib/publicAnswers';

describe('public answers LGPD defaults', () => {
  it('hides personal contacts while preserving the center phone', () => {
    const visible = filterResponsesForPublic([
      { _id: '1', QUESTION: 'Seu Nome', ANSWER: 'Pessoa' },
      { _id: '2', QUESTION: 'E-mail do Responsável', ANSWER: 'pessoa@example.org' },
      { _id: '3', QUESTION: 'Telefone (se houver)', ANSWER: '(11) 0000-0000' },
    ]);
    expect(visible.map((item) => item._id)).toEqual(['3']);
  });
});

describe('public answer formatting', () => {
  it.each([
    ['true', 'Sim'],
    ['TRUE', 'Sim'],
    ['false', 'Não'],
    ['False', 'Não'],
    ['Resposta livre', 'Resposta livre'],
  ])('formats %s as %s', (value, expected) => {
    expect(formatPublicAnswer(value)).toBe(expected);
  });
});
