import { describe, expect, it } from 'vitest';
import { backupFileName, parseBackup, serializeBackup } from '../backup';
import { demoState, emptyState } from '../state';

const TODAY = '2026-11-27';
let n = 0;
const newId = () => `id${n++}`;

describe('backup', () => {
  it('exporta e importa os mesmos dados', () => {
    const state = demoState(TODAY, newId);
    const text = serializeBackup(state, '2026-11-27T12:00:00.000Z');
    const res = parseBackup(text, TODAY);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.state).toEqual(state);
    expect(res.summary.transactions).toBe(state.transactions.length);
    expect(res.summary.exportedAt).toBe('2026-11-27T12:00:00.000Z');
  });

  it('não leva ações nem estado de tela que estejam junto do estado', () => {
    const withExtras = { ...emptyState(TODAY), hydrated: true, celebrations: [{ title: 'x' }], loadDemo: () => {} };
    const parsed = JSON.parse(serializeBackup(withExtras, 'x'));
    expect(Object.keys(parsed.data)).not.toContain('hydrated');
    expect(Object.keys(parsed.data)).not.toContain('celebrations');
    expect(Object.keys(parsed.data)).not.toContain('loadDemo');
  });

  it('recusa arquivos que não são backup', () => {
    expect(parseBackup('não é json', TODAY).ok).toBe(false);
    expect(parseBackup('{"format":"outra-coisa"}', TODAY).ok).toBe(false);
    expect(parseBackup('{"format":"monecont-backup","version":99,"data":{}}', TODAY).ok).toBe(false);
    expect(parseBackup('{"format":"monecont-backup","version":1,"data":{}}', TODAY).ok).toBe(false);
    expect(parseBackup('{"format":"monecont-backup","version":1,"data":{"profile":{},"transactions":"x"}}', TODAY).ok).toBe(false);
  });

  it('completa campos que faltam num backup antigo', () => {
    const text = JSON.stringify({ format: 'monecont-backup', version: 1, data: { profile: { name: 'Jean', onboarded: true } } });
    const res = parseBackup(text, TODAY);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.state.profile.name).toBe('Jean');
    expect(res.state.profile.objective).toBe('controle');
    expect(res.state.transactions).toEqual([]);
    expect(res.state.categories.length).toBeGreaterThan(0);
    expect(res.state.progress.xp).toBe(0);
  });

  it('nomeia o arquivo com a data', () => {
    expect(backupFileName('2026-11-27')).toBe('monecont-backup-2026-11-27.json');
  });
});
