// Tipos de linha (subconjunto exibido) das tabelas do Supabase (SPEC §6). Não é o schema completo —
// só as colunas que o dashboard lê/mostra. Dinheiro em centavos (bigint → number aqui).

export interface Client {
  id: string;
  slug: string;
  name: string;
  ad_account_id: string | null;
  currency: string;
  daily_budget_cap_cents: number;
  default_landing_url: string | null;
  created_at: string;
}

export type EntityStatus = 'ACTIVE' | 'PAUSED' | 'DELETED' | 'ARCHIVED';

export interface Campaign {
  id: string;
  client_id: string;
  meta_campaign_id: string | null;
  name: string;
  objective: string;
  budget_mode: 'CBO' | 'ABO';
  daily_budget_cents: number | null;
  status: EntityStatus;
  created_at: string;
}

export type AnalysisVerdict =
  | 'healthy'
  | 'watch'
  | 'underperforming'
  | 'learning'
  | 'no_data'
  | 'error';

export interface Analysis {
  id: string;
  client_id: string;
  objective: string | null;
  overall_verdict: AnalysisVerdict;
  summary: string | null;
  window_start: string | null;
  window_stop: string | null;
  created_at: string;
}

export interface FunnelEvent {
  id: string;
  analysis_id: string;
  level: 'account' | 'campaign' | 'ad_set' | 'ad';
  meta_entity_id: string | null;
  step_order: number;
  event_type: string;
  count: number | null;
  value_cents: number | null;
  cost_per_event_cents: number | null;
  cvr_from_prev: number | null;
  cvr_from_top: number | null;
}

export type JobStatus = 'pending' | 'claimed' | 'running' | 'completed' | 'failed' | 'cancelled';
export type JobKind =
  | 'create'
  | 'create_sales'
  | 'activate'
  | 'analyze'
  | 'summarize'
  | 'landing'
  | 'landing_publish'
  | 'landing_edit';

export interface AgentJob {
  id: string;
  client_id: string | null;
  skill: string;
  kind: JobKind;
  status: JobStatus;
  created_at: string;
  finished_at: string | null;
  error: string | null;
}

export type LpStatus = 'draft' | 'building' | 'deployed' | 'failed';
export type LpDraftStatus = 'empty' | 'generating' | 'ready' | 'editing' | 'publishing';

export interface LandingPage {
  id: string;
  client_id: string;
  subdomain: string | null;
  url: string | null;
  price_cents: number | null;
  noindex: boolean;
  status: LpStatus;
  draft_status: LpDraftStatus;
  created_at: string;
}

/** Uma seção de landing page (linha de landing_page_sections). `fields` é o mapa editável. */
export interface LandingPageSection {
  id: string;
  landing_page_id: string;
  type: string;
  position: number;
  enabled: boolean;
  fields: Record<string, unknown> | null;
  version: number;
  updated_at: string;
}

export type WatchPhase = 'watching' | 'reviewing' | 'notifying' | 'done' | 'failed';
export type NarrationKind = 'status' | 'opinion' | 'system';

export interface NexusNarration {
  id: string;
  watch_id: string | null;
  session_id: string | null;
  text: string;
  kind: NarrationKind;
  image_path: string | null;
  created_at: string;
}
