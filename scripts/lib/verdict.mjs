// Constantes de enums de análise — espelham o schema (migration 0001). Fonte única para validação
// de fronteira nas skills/scripts headless (Regra de Segurança §validação): rejeitar antes do REST.

/** enum analysis_verdict */
export const ANALYSIS_VERDICTS = [
  'healthy',
  'watch',
  'underperforming',
  'learning',
  'no_data',
  'error',
];

/** enum metric_level */
export const METRIC_LEVELS = ['campaign', 'ad_set', 'ad'];

/** enum funnel_level (inclui 'account') */
export const FUNNEL_LEVELS = ['account', 'campaign', 'ad_set', 'ad'];

/** enum finding_severity */
export const FINDING_SEVERITIES = ['info', 'low', 'medium', 'high', 'critical'];
