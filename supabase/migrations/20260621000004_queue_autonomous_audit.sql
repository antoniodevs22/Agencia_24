-- Migration 0004 — Fila & autônomo + auditoria/dashboard
-- SPEC-000 §6. agent_jobs (≤1 job ativo por (client_id,kind) e (landing_page_id,kind)),
-- autonomous_watches, nexus_narrations, operation_logs, agent_events, daily_summaries, lp_events.
-- Tabelas de log/evento são append-only (sem updated_at). lp_events NUNCA contém PII.

-- ── Fila: agent_jobs ─────────────────────────────────────────────────────────
create table agent_jobs (
  id               uuid primary key default gen_random_uuid(),
  client_id        uuid references clients (id) on delete cascade,
  landing_page_id  uuid references landing_pages (id) on delete cascade,
  skill            text not null,
  kind             agent_job_kind not null,
  args             jsonb not null default '{}',
  status           agent_job_status not null default 'pending',
  worker           text,
  claimed_at       timestamptz,
  started_at       timestamptz,
  finished_at      timestamptz,
  exit_code        integer,
  result           jsonb,
  error            text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- Claim eficiente: o job pending mais antigo primeiro.
create index agent_jobs_pending_idx
  on agent_jobs (created_at)
  where status = 'pending';

-- Idempotência: no máximo 1 job ATIVO (pending/claimed/running) por chave de trabalho.
create unique index agent_jobs_active_client_kind_uidx
  on agent_jobs (client_id, kind)
  where status in ('pending', 'claimed', 'running') and client_id is not null;
create unique index agent_jobs_active_landing_kind_uidx
  on agent_jobs (landing_page_id, kind)
  where status in ('pending', 'claimed', 'running') and landing_page_id is not null;

-- ── Autônomo: autonomous_watches ─────────────────────────────────────────────
create table autonomous_watches (
  id                       uuid primary key default gen_random_uuid(),
  client_id                uuid references clients (id) on delete cascade,
  target_kind              text not null,
  target_id                uuid,
  agent_job_id             uuid references agent_jobs (id) on delete set null,
  publish_job_id           uuid references agent_jobs (id) on delete set null,
  session_id               text,
  phase                    watch_phase not null default 'watching',
  last_event_ts            timestamptz,
  last_narrated_milestone  text,
  result                   jsonb,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);
create index autonomous_watches_active_idx
  on autonomous_watches (created_at)
  where phase in ('watching', 'reviewing', 'notifying');

-- ── Autônomo: nexus_narrations (append-only) ─────────────────────────────────
create table nexus_narrations (
  id          uuid primary key default gen_random_uuid(),
  watch_id    uuid references autonomous_watches (id) on delete cascade,
  session_id  text,
  text        text not null,
  kind        narration_kind not null default 'status',
  image_path  text,
  spoken_at   timestamptz,
  created_at  timestamptz not null default now()
);
create index nexus_narrations_watch_id_idx on nexus_narrations (watch_id);
create index nexus_narrations_session_id_idx on nexus_narrations (session_id);

-- ── Auditoria: operation_logs (append-only) ──────────────────────────────────
create table operation_logs (
  id           uuid primary key default gen_random_uuid(),
  client_id    uuid references clients (id) on delete set null,
  entity_type  text not null,
  entity_id    text,
  action       operation_action not null,
  actor        text,
  summary      text,
  details      jsonb,
  created_at   timestamptz not null default now()
);
create index operation_logs_client_id_idx on operation_logs (client_id);
create index operation_logs_created_at_idx on operation_logs (created_at desc);

-- ── Observabilidade: agent_events (append-only) ──────────────────────────────
create table agent_events (
  id            uuid primary key default gen_random_uuid(),
  run_id        text,
  agent_job_id  uuid references agent_jobs (id) on delete set null,
  agent_name    text,
  agent_type    agent_actor_type,
  event_type    agent_event_type not null,
  tool_name     text,
  payload       jsonb,
  created_at    timestamptz not null default now()
);
create index agent_events_run_id_idx on agent_events (run_id);
create index agent_events_agent_job_id_idx on agent_events (agent_job_id);

-- ── Dashboard: daily_summaries (upsert por (client_id, summary_date)) ─────────
create table daily_summaries (
  id            uuid primary key default gen_random_uuid(),
  client_id     uuid not null references clients (id) on delete cascade,
  summary_date  date not null,
  summary       text,
  structured    jsonb,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (client_id, summary_date)
);

-- ── Tracking: lp_events (espelho NO-PII; append-only) ────────────────────────
create table lp_events (
  id               uuid primary key default gen_random_uuid(),
  event_id         text not null unique,
  landing_page_id  uuid references landing_pages (id) on delete set null,
  event_type       text not null,
  utm_source       text,
  utm_medium       text,
  utm_campaign     text,
  utm_content      text,
  utm_term         text,
  country          text,
  value_cents      bigint check (value_cents >= 0),
  currency         text,
  has_email        boolean not null default false,
  has_phone        boolean not null default false,
  created_at       timestamptz not null default now()
);
create index lp_events_landing_page_id_idx on lp_events (landing_page_id);
create index lp_events_created_at_idx on lp_events (created_at desc);

-- ── updated_at triggers (apenas tabelas mutáveis) ────────────────────────────
create trigger set_updated_at before update on agent_jobs
  for each row execute function set_updated_at();
create trigger set_updated_at before update on autonomous_watches
  for each row execute function set_updated_at();
create trigger set_updated_at before update on daily_summaries
  for each row execute function set_updated_at();

-- ── RLS deny-by-default ──────────────────────────────────────────────────────
alter table agent_jobs          enable row level security;
alter table autonomous_watches  enable row level security;
alter table nexus_narrations    enable row level security;
alter table operation_logs      enable row level security;
alter table agent_events        enable row level security;
alter table daily_summaries     enable row level security;
alter table lp_events           enable row level security;
