import { describe, expect, it } from 'vitest';

import { decideSync, hasLocalData } from '../sync';
import { emptyState } from '../state';

const T1 = '2026-11-28T10:00:00.000Z';
const T2 = '2026-11-28T12:00:00.000Z';

describe('sincronização da conta Monecont', () => {
  it('aparelho novo, sem nada: baixa da nuvem', () => {
    expect(decideSync({ userId: 'u', localHasData: false, meta: null, remote: { updatedAt: T1 } })).toBe('pull');
  });

  it('quem já usava sem conta e cria a conta: sobe o que tem', () => {
    expect(decideSync({ userId: 'u', localHasData: true, meta: null, remote: null })).toBe('push');
  });

  it('dados no aparelho e na nuvem, primeira vez com a conta aqui: pergunta qual fica', () => {
    expect(decideSync({ userId: 'u', localHasData: true, meta: null, remote: { updatedAt: T1 } })).toBe('ask');
  });

  it('nada mudou na nuvem desde a última vez: sobe as mudanças daqui', () => {
    expect(decideSync({ userId: 'u', localHasData: true, meta: { userId: 'u', remoteUpdatedAt: T1 }, remote: { updatedAt: T1 } })).toBe('push');
  });

  it('outro aparelho salvou depois: baixa a versão nova', () => {
    expect(decideSync({ userId: 'u', localHasData: true, meta: { userId: 'u', remoteUpdatedAt: T1 }, remote: { updatedAt: T2 } })).toBe('pull');
  });

  it('dados de outra conta neste aparelho nunca sobem para a conta nova', () => {
    expect(decideSync({ userId: 'b', localHasData: true, meta: { userId: 'a', remoteUpdatedAt: T1 }, remote: null })).toBe('reset');
    expect(decideSync({ userId: 'b', localHasData: true, meta: { userId: 'a', remoteUpdatedAt: T1 }, remote: { updatedAt: T2 } })).toBe('pull');
  });

  it('sem dados dos dois lados: nada a fazer', () => {
    expect(decideSync({ userId: 'u', localHasData: false, meta: null, remote: null })).toBe('none');
  });

  it('cadastro feito ou lançamento conta como dado do aparelho', () => {
    const empty = emptyState('2026-11-28');
    expect(hasLocalData(empty)).toBe(false);
    expect(hasLocalData({ ...empty, profile: { ...empty.profile, onboarded: true } })).toBe(true);
  });
});
