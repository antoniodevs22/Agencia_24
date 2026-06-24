// Máquina de fases do modo autônomo do Nexus (Onda 9, ADR-0019). PURA e sem I/O → testável por stubs.
// Dado o watch atual + o estado OBSERVADO do job real, calcula a próxima fase, o milestone e a
// narração candidata (≤1). A narração só "conta" quando o milestone difere do último narrado
// (idempotência por cursor) — assim reexecutar o mesmo tick não duplica narração nem reavança a fase.
//
// Fases: watching → reviewing → notifying → done   (+ failed). Cada tick avança no máximo uma fase.

/** Estados ATIVOS de um agent_job observado (ainda trabalhando). */
const ACTIVE_JOB = new Set(['pending', 'claimed', 'running']);
/** Estados de FALHA de um agent_job observado. */
const FAILED_JOB = new Set(['failed', 'cancelled']);

/** Milestones monotônicos (cursor de idempotência em last_narrated_milestone). */
export const MILESTONES = Object.freeze({
  watching: 'watching',
  completed: 'completed',
  reviewed: 'reviewed',
  notified: 'notified',
  failed: 'failed',
});

/**
 * @typedef {Object} Observed
 * @property {string|null} jobStatus  status do agent_job observado (null = sem job vinculado)
 * @property {string|null} [jobError] erro do job (se falhou)
 * @property {string|null} [reviewText] texto da opinião de review (calculado fora; fase reviewing)
 *
 * @typedef {Object} WatchState
 * @property {string} phase
 * @property {string|null} last_narrated_milestone
 *
 * @typedef {Object} Advance
 * @property {string} phase                 próxima fase (persistir sempre)
 * @property {string} milestone             milestone calculado (persistir sempre)
 * @property {{text:string, kind:string}|null} narration  narração a inserir (≤1; null = nada)
 * @property {boolean} terminal             fase final atingida (done/failed)
 */

/**
 * Calcula a transição de UM tick. PURA.
 * @param {WatchState} watch
 * @param {Observed} observed
 * @returns {Advance}
 */
export function advanceWatch(watch, observed) {
  const phase = watch.phase;
  const last = watch.last_narrated_milestone ?? null;
  const status = observed?.jobStatus ?? null;

  /** Emite a narração só se o milestone for novo (idempotência). */
  const gate = (milestone, text, kind) =>
    milestone !== last ? { text, kind } : null;

  if (phase === 'watching') {
    if (status === 'completed') {
      return {
        phase: 'reviewing',
        milestone: MILESTONES.completed,
        narration: gate(MILESTONES.completed, 'A tarefa terminou — vou revisar o resultado.', 'status'),
        terminal: false,
      };
    }
    if (status && FAILED_JOB.has(status)) {
      const why = observed?.jobError ? `: ${String(observed.jobError).slice(0, 140)}` : '';
      return {
        phase: 'failed',
        milestone: MILESTONES.failed,
        narration: gate(MILESTONES.failed, `A tarefa falhou${why}.`, 'status'),
        terminal: true,
      };
    }
    // Ainda trabalhando (ACTIVE_JOB ou sem job): narra "trabalhando" só na 1ª vez.
    return {
      phase: 'watching',
      milestone: MILESTONES.watching,
      narration: gate(MILESTONES.watching, 'Ainda estou trabalhando nisso…', 'status'),
      terminal: false,
    };
  }

  if (phase === 'reviewing') {
    const text = observed?.reviewText?.trim() || 'Revisei o resultado e está consistente.';
    return {
      phase: 'notifying',
      milestone: MILESTONES.reviewed,
      narration: gate(MILESTONES.reviewed, text, 'opinion'),
      terminal: false,
    };
  }

  if (phase === 'notifying') {
    return {
      phase: 'done',
      milestone: MILESTONES.notified,
      narration: gate(MILESTONES.notified, 'Pronto — te avisei e registrei o resultado.', 'system'),
      terminal: true,
    };
  }

  // done / failed (ou fase desconhecida) → terminal, sem narração nem avanço.
  return { phase, milestone: last ?? phase, narration: null, terminal: true };
}

export { ACTIVE_JOB, FAILED_JOB };
