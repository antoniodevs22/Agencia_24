// Resumo diário — agregação PURA das análises do dia (sem I/O), testável isoladamente.
// SPEC §8 Onda 4 + ADR-0024 (análise diária de TODAS as campanhas → 1 linha por (client, dia)).

import { ANALYSIS_VERDICTS } from './verdict.mjs';

/** Data UTC no formato YYYY-MM-DD (chave de daily_summaries.summary_date). */
export function utcDateString(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

/**
 * Agrega as análises de um dia em um objeto `structured` determinístico para daily_summaries.
 * Não inventa texto — só conta e tabula; a narrativa em prosa é responsabilidade da skill.
 * @param {Array<object>} analyses linhas de `analyses` (objective, overall_verdict, summary, ...)
 * @param {string} summaryDate YYYY-MM-DD
 */
export function aggregateAnalyses(analyses, summaryDate) {
  const list = Array.isArray(analyses) ? analyses : [];
  const verdicts = Object.fromEntries(ANALYSIS_VERDICTS.map((v) => [v, 0]));
  for (const a of list) {
    const v = a?.overall_verdict;
    if (v && v in verdicts) verdicts[v] += 1;
  }
  // "Precisa de atenção" = qualquer veredito não-saudável e não-vazio.
  const needsAttention = verdicts.underperforming + verdicts.watch + verdicts.error;
  return {
    summary_date: summaryDate,
    analyses_count: list.length,
    verdicts,
    needs_attention: needsAttention,
    objectives: [...new Set(list.map((a) => a?.objective).filter(Boolean))],
  };
}
