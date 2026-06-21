-- Migration 0003 — Analytics + landing pages
-- SPEC-000 §6. analyses → metric_snapshots/analysis_findings/funnel_events;
-- products → landing_pages → landing_page_sections.
-- Tabelas de resultado de análise são append-only (sem updated_at); LP/products são mutáveis.

-- ── Analytics: analyses ──────────────────────────────────────────────────────
create table analyses (
  id                 uuid primary key default gen_random_uuid(),
  client_id          uuid not null references clients (id) on delete cascade,
  objective          text,
  window_start       timestamptz,
  window_stop        timestamptz,
  compare_window     text,
  entities_analyzed  jsonb,
  overall_verdict    analysis_verdict not null default 'no_data',
  summary            text,
  triggered_by       text,
  created_at         timestamptz not null default now()
);
create index analyses_client_id_idx on analyses (client_id);
create index analyses_created_at_idx on analyses (created_at desc);

-- ── Analytics: metric_snapshots ──────────────────────────────────────────────
create table metric_snapshots (
  id                      uuid primary key default gen_random_uuid(),
  analysis_id             uuid not null references analyses (id) on delete cascade,
  level                   metric_level not null,
  meta_entity_id          text,
  impressions             bigint,
  spend_cents             bigint check (spend_cents >= 0),
  ctr                     numeric(8, 4),
  cpc_cents               bigint check (cpc_cents >= 0),
  cpm_cents               bigint check (cpm_cents >= 0),
  landing_page_views      bigint,
  cplpv_cents             bigint check (cplpv_cents >= 0),
  results                 bigint,
  cost_per_result_cents   bigint check (cost_per_result_cents >= 0),
  rankings                jsonb,
  raw                     jsonb,
  created_at              timestamptz not null default now()
);
create index metric_snapshots_analysis_id_idx on metric_snapshots (analysis_id);

-- ── Analytics: analysis_findings ─────────────────────────────────────────────
create table analysis_findings (
  id                   uuid primary key default gen_random_uuid(),
  analysis_id          uuid not null references analyses (id) on delete cascade,
  severity             finding_severity not null default 'info',
  diagnosis            text,
  evidence             jsonb,
  recommended_action   text,
  recommendation_type  text,
  confidence           numeric(4, 3) check (confidence >= 0 and confidence <= 1),
  is_significant       boolean not null default false,
  created_at           timestamptz not null default now()
);
create index analysis_findings_analysis_id_idx on analysis_findings (analysis_id);

-- ── Analytics: funnel_events ─────────────────────────────────────────────────
create table funnel_events (
  id                    uuid primary key default gen_random_uuid(),
  analysis_id           uuid not null references analyses (id) on delete cascade,
  level                 funnel_level not null,
  meta_entity_id        text,
  step_order            integer not null,
  event_type            funnel_event_type not null,
  count                 bigint,
  value_cents           bigint check (value_cents >= 0),
  cost_per_event_cents  bigint check (cost_per_event_cents >= 0),
  cvr_from_prev         numeric(8, 6),
  cvr_from_top          numeric(8, 6),
  created_at            timestamptz not null default now()
);
create index funnel_events_analysis_id_idx on funnel_events (analysis_id);

-- ── Landing pages: products ──────────────────────────────────────────────────
create table products (
  id                  uuid primary key default gen_random_uuid(),
  client_id           uuid not null references clients (id) on delete cascade,
  slug                text not null,
  name                text not null,
  brief_path          text,
  brief               jsonb,
  default_subdomain   text,
  status              text not null default 'active',
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (client_id, slug)
);
create index products_client_id_idx on products (client_id);

-- ── Landing pages: landing_pages ─────────────────────────────────────────────
create table landing_pages (
  id                    uuid primary key default gen_random_uuid(),
  client_id             uuid not null references clients (id) on delete cascade,
  product_id            uuid references products (id) on delete set null,
  subdomain             text unique,
  fqdn                  text,
  url                   text,
  content_spec          jsonb,
  tracking              jsonb,
  theme                 jsonb,
  settings              jsonb,
  checkout_url          text,
  price_cents           bigint check (price_cents >= 0),
  cart_state            lp_cart_state not null default 'closed',
  noindex               boolean not null default true,
  ssl_status            text,
  status                lp_status not null default 'draft',
  draft_status          lp_draft_status not null default 'empty',
  published_snapshot    jsonb,
  repo_path             text,
  cloudflare_project_id text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create index landing_pages_client_id_idx on landing_pages (client_id);
create index landing_pages_product_id_idx on landing_pages (product_id);

-- ── Landing pages: landing_page_sections ─────────────────────────────────────
create table landing_page_sections (
  id                uuid primary key default gen_random_uuid(),
  landing_page_id   uuid not null references landing_pages (id) on delete cascade,
  type              text not null,
  position          integer not null default 0,
  enabled           boolean not null default true,
  fields            jsonb,
  version           integer not null default 1,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (landing_page_id, type)
);
create index landing_page_sections_landing_page_id_idx
  on landing_page_sections (landing_page_id);

-- ── updated_at triggers (apenas tabelas mutáveis) ────────────────────────────
create trigger set_updated_at before update on products
  for each row execute function set_updated_at();
create trigger set_updated_at before update on landing_pages
  for each row execute function set_updated_at();
create trigger set_updated_at before update on landing_page_sections
  for each row execute function set_updated_at();

-- ── RLS deny-by-default ──────────────────────────────────────────────────────
alter table analyses              enable row level security;
alter table metric_snapshots      enable row level security;
alter table analysis_findings     enable row level security;
alter table funnel_events         enable row level security;
alter table products              enable row level security;
alter table landing_pages         enable row level security;
alter table landing_page_sections enable row level security;
