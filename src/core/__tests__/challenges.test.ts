import { describe, expect, it } from 'vitest';

import { challengeStatus, challengesToFinish } from '../challenges';
import { earnedProDays, inviteCode, inviteLink, validInviteCode } from '../rewards';
import type { Goal, Transaction } from '../types';

const tx = (date: string, categoryId: string, amount = -4000): Transaction => ({
  id: `${date}-${categoryId}`,
  date,
  description: categoryId,
  amount,
  categoryId,
  accountId: 'a',
  source: 'manual',
  fingerprint: `${date}-${categoryId}`,
});

const goal = (dates: string[]): Goal => ({
  id: 'g',
  name: 'Reserva',
  kind: 'reserva',
  target: 1000000,
  saved: 0,
  monthlyContribution: 0,
  createdAt: '2026-11-01',
  contributions: dates.map((date) => ({ date, amount: 5000 })),
});

describe('desafios de 30 dias (sem culpa)', () => {
  const run = { id: 'sem-delivery', startedAt: '2026-11-01' };

  it('um deslize não zera: só aquele dia não conta', () => {
    const s = { transactions: [tx('2026-11-05', 'delivery'), tx('2026-11-05', 'delivery'), tx('2026-11-06', 'mercado')], goals: [] };
    const st = challengeStatus(s, run, '2026-11-10')!;
    expect(st.day).toBe(10);
    expect(st.slips).toBe(1);
    expect(st.score).toBe(9);
    expect(st.ended).toBe(false);
    // Ainda dá ouro? Não: um deslize tira o ouro, mas a prata continua possível.
    expect(st.medal).toBe('prata');
  });

  it('no fim, o broche sai pelo placar: 30 limpos = ouro, 25 = prata, 20 = bronze', () => {
    const limpo = challengeStatus({ transactions: [], goals: [] }, run, '2026-12-05')!;
    expect(limpo.ended).toBe(true);
    expect(limpo.score).toBe(30);
    expect(limpo.medal).toBe('ouro');
    const seis = ['02', '04', '06', '08', '10', '12'].map((d) => tx(`2026-11-${d}`, 'delivery'));
    expect(challengeStatus({ transactions: seis, goals: [] }, run, '2026-12-05')!.medal).toBe('bronze');
    const onze = Array.from({ length: 11 }, (_, i) => tx(`2026-11-${String(i + 1).padStart(2, '0')}`, 'delivery'));
    expect(challengeStatus({ transactions: onze, goals: [] }, run, '2026-12-05')!.medal).toBeNull();
  });

  it('o que acontece fora da janela não conta', () => {
    const s = { transactions: [tx('2026-10-31', 'delivery'), tx('2026-12-01', 'delivery')], goals: [] };
    expect(challengeStatus(s, run, '2026-12-05')!.slips).toBe(0);
  });

  it('guardar toda semana conta semanas com aporte', () => {
    const r = { id: 'guardar-toda-semana', startedAt: '2026-11-02' }; // segunda-feira
    const s = { transactions: [], goals: [goal(['2026-11-03', '2026-11-04', '2026-11-12', '2026-11-25'])] };
    const st = challengeStatus(s, r, '2026-12-05')!;
    expect(st.score).toBe(3);
    expect(st.medal).toBe('prata');
  });

  it('lista os desafios que terminaram e ainda não deram broche', () => {
    const runs = [
      { id: 'sem-delivery', startedAt: '2026-10-01' },
      { id: 'sem-impulso', startedAt: '2026-11-20' },
      { id: 'guardar-toda-semana', startedAt: '2026-09-01', finishedAt: '2026-10-01', medal: 'ouro' as const },
    ];
    expect(challengesToFinish({ transactions: [], goals: [] }, runs, '2026-12-01').map((s) => s.def.id)).toEqual(['sem-delivery']);
  });
});

describe('Pro ganho', () => {
  it('cada 4 semanas organizadas (não precisam ser seguidas) valem 7 dias', () => {
    const weeks = ['2026-W01', '2026-W03', '2026-W10', '2026-W20', '2026-W21', '2026-W30'];
    const d = earnedProDays({ organizedWeeks: weeks }, 0);
    expect(d.fromWeeks).toBe(7);
    expect(d.weeksToNext).toBe(2);
  });

  it('cada amigo confirmado vale 30 dias', () => {
    expect(earnedProDays({ organizedWeeks: [] }, 2)).toMatchObject({ fromReferrals: 60, total: 60 });
  });

  it('convite: código curto, link e validação', () => {
    const code = inviteCode('3F2A9C1B-0000-4000-8000-000000000000');
    expect(code).toBe('3f2a9c1b');
    expect(inviteLink('https://monecont.vercel.app/', code)).toBe('https://monecont.vercel.app/?convite=3f2a9c1b');
    expect(validInviteCode(' 3F2A9C1B ')).toBe('3f2a9c1b');
    expect(validInviteCode('<script>')).toBeNull();
  });
});
