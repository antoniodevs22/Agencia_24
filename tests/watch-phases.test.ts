import { describe, expect, it } from 'vitest';
// @ts-expect-error — lib de runtime em ESM puro (.mjs), sem .d.ts; testamos o comportamento.
import { advanceWatch, MILESTONES } from '../scripts/lib/watch-phases.mjs';

// Máquina de fases do modo autônomo (Onda 9, ADR-0019): watching→reviewing→notifying→done (+failed).
// Contratos: ≤1 narração por tick; idempotência por milestone; avança no máximo 1 fase por tick.

describe('advanceWatch — fase watching', () => {
  it('job ainda rodando: narra "trabalhando" só na 1ª vez (milestone novo)', () => {
    const first = advanceWatch({ phase: 'watching', last_narrated_milestone: null }, { jobStatus: 'running' });
    expect(first.phase).toBe('watching');
    expect(first.milestone).toBe(MILESTONES.watching);
    expect(first.narration).not.toBeNull();

    const again = advanceWatch(
      { phase: 'watching', last_narrated_milestone: 'watching' },
      { jobStatus: 'running' },
    );
    expect(again.phase).toBe('watching');
    expect(again.narration).toBeNull(); // idempotente: mesmo milestone → sem narração
  });

  it('job completed: avança para reviewing com narração de status', () => {
    const r = advanceWatch({ phase: 'watching', last_narrated_milestone: 'watching' }, { jobStatus: 'completed' });
    expect(r.phase).toBe('reviewing');
    expect(r.milestone).toBe(MILESTONES.completed);
    expect(r.narration?.kind).toBe('status');
    expect(r.terminal).toBe(false);
  });

  it('job failed: vai para failed (terminal) e narra o motivo sem PII', () => {
    const r = advanceWatch(
      { phase: 'watching', last_narrated_milestone: 'watching' },
      { jobStatus: 'failed', jobError: 'run-skill exit 1' },
    );
    expect(r.phase).toBe('failed');
    expect(r.milestone).toBe(MILESTONES.failed);
    expect(r.terminal).toBe(true);
    expect(r.narration?.text).toContain('run-skill exit 1');
  });
});

describe('advanceWatch — reviewing → notifying → done', () => {
  it('reviewing: usa a opinião injetada (kind opinion) e vai para notifying', () => {
    const r = advanceWatch(
      { phase: 'reviewing', last_narrated_milestone: 'completed' },
      { jobStatus: 'completed', reviewText: 'Página no ar, 17 seções.' },
    );
    expect(r.phase).toBe('notifying');
    expect(r.milestone).toBe(MILESTONES.reviewed);
    expect(r.narration?.kind).toBe('opinion');
    expect(r.narration?.text).toBe('Página no ar, 17 seções.');
  });

  it('notifying: encerra em done (terminal) com narração system', () => {
    const r = advanceWatch({ phase: 'notifying', last_narrated_milestone: 'reviewed' }, { jobStatus: 'completed' });
    expect(r.phase).toBe('done');
    expect(r.milestone).toBe(MILESTONES.notified);
    expect(r.narration?.kind).toBe('system');
    expect(r.terminal).toBe(true);
  });
});

describe('advanceWatch — terminal e idempotência', () => {
  it('fase done: no-op, sem narração nem avanço', () => {
    const r = advanceWatch({ phase: 'done', last_narrated_milestone: 'notified' }, { jobStatus: 'completed' });
    expect(r.phase).toBe('done');
    expect(r.narration).toBeNull();
    expect(r.terminal).toBe(true);
  });

  it('reexecutar reviewing com milestone já narrado não duplica narração', () => {
    const r = advanceWatch(
      { phase: 'reviewing', last_narrated_milestone: 'reviewed' },
      { jobStatus: 'completed', reviewText: 'x' },
    );
    expect(r.phase).toBe('notifying'); // a fase ainda avança…
    expect(r.narration).toBeNull(); // …mas sem narração repetida
  });
});
