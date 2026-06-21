-- Migration 0001 — Extensões, enums e helpers
-- SPEC-000 §6. Base para as demais migrations: tipos enumerados + trigger de updated_at.
-- Dinheiro sempre em centavos (inteiro). IDs externos da Meta em text.

-- ── Extensões ────────────────────────────────────────────────────────────────
-- pgcrypto fornece gen_random_uuid() para PKs.
create extension if not exists pgcrypto;

-- ── Enums (apenas para domínios fechados; campos livres da Meta ficam em text) ─

-- Hierarquia Meta
create type budget_mode as enum ('CBO', 'ABO');
create type entity_status as enum ('ACTIVE', 'PAUSED', 'DELETED', 'ARCHIVED');

-- Analytics
create type analysis_verdict as enum (
  'healthy', 'watch', 'underperforming', 'learning', 'no_data', 'error'
);
create type metric_level as enum ('campaign', 'ad_set', 'ad');
create type funnel_level as enum ('account', 'campaign', 'ad_set', 'ad');
create type funnel_event_type as enum (
  'impression', 'link_click', 'landing_page_view',
  'view_content', 'add_to_cart', 'initiate_checkout', 'purchase'
);
create type finding_severity as enum ('info', 'low', 'medium', 'high', 'critical');

-- Landing pages
create type lp_cart_state as enum ('open', 'closed');
create type lp_status as enum ('draft', 'building', 'deployed', 'failed');
create type lp_draft_status as enum (
  'empty', 'generating', 'ready', 'editing', 'publishing'
);

-- Fila & autônomo
create type agent_job_kind as enum (
  'create', 'create_sales', 'activate', 'analyze',
  'summarize', 'landing', 'landing_publish', 'landing_edit'
);
create type agent_job_status as enum (
  'pending', 'claimed', 'running', 'completed', 'failed', 'cancelled'
);
create type watch_phase as enum (
  'watching', 'reviewing', 'notifying', 'done', 'failed'
);
create type narration_kind as enum ('status', 'opinion', 'system');

-- Auditoria & dashboard
create type operation_action as enum ('create', 'update', 'delete', 'activate', 'pause');
create type agent_actor_type as enum ('skill', 'subagent', 'tool', 'system');
create type agent_event_type as enum ('start', 'step', 'decision', 'error', 'end');

-- ── Helper: set_updated_at() ─────────────────────────────────────────────────
-- Mantém updated_at em sincronia a cada UPDATE. Aplicado por trigger em toda
-- tabela mutável. search_path fixado para evitar shadowing (defensivo).
create or replace function set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
