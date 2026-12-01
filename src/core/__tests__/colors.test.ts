import { describe, expect, it } from 'vitest';

import { DEFAULT_CATEGORIES, refreshCategoryColors } from '../categories';

describe('cores das categorias padrão', () => {
  it('troca o roxo antigo pela cor nova e respeita a cor escolhida pela pessoa', () => {
    const old = DEFAULT_CATEGORIES.map((c) =>
      c.id === 'educacao' ? { ...c, color: '#B28BFF' } : c.id === 'assinaturas' ? { ...c, color: '#123456' } : c,
    );
    const out = refreshCategoryColors({ categories: old });
    expect(out.categories.find((c) => c.id === 'educacao')?.color).toBe('#2DD4BF');
    expect(out.categories.find((c) => c.id === 'assinaturas')?.color).toBe('#123456');
  });

  it('não mexe em nada quando já está tudo na paleta nova', () => {
    const state = { categories: DEFAULT_CATEGORIES };
    expect(refreshCategoryColors(state)).toBe(state);
  });

  it('nenhuma categoria padrão nasce roxa', () => {
    const purple = /^#(B28BFF|E879F9|7C4DDB|C792FF)$/i;
    expect(DEFAULT_CATEGORIES.filter((c) => purple.test(c.color))).toEqual([]);
  });
});
