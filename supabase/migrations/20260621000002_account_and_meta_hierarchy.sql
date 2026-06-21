-- Migration 0002 — Conta + hierarquia Meta + criativo
-- SPEC-000 §6. clients → campaigns → ad_sets → ads → creatives (+ generated_images).
-- RLS deny-by-default (enable sem policy) em toda tabela; trigger updated_at onde há a coluna.
-- Dinheiro em centavos; IDs externos da Meta em text; payload cru em raw_spec.

-- ── Conta ────────────────────────────────────────────────────────────────────
create table clients (
  id                      uuid primary key default gen_random_uuid(),
  slug                    text not null unique,
  name                    text not null,
  ad_account_id           text unique,
  business_manager_id     text,
  facebook_page_id        text,
  default_landing_url     text,
  daily_budget_cap_cents  bigint not null default 5000 check (daily_budget_cap_cents >= 0),
  currency                text not null default 'BRL',
  materials_path          text,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

-- ── Hierarquia Meta: campaigns ───────────────────────────────────────────────
create table campaigns (
  id                     uuid primary key default gen_random_uuid(),
  client_id              uuid not null references clients (id) on delete cascade,
  meta_campaign_id       text unique,
  name                   text not null,
  objective              text not null,
  budget_mode            budget_mode not null default 'ABO',
  daily_budget_cents     bigint check (daily_budget_cents >= 0),
  status                 entity_status not null default 'PAUSED',
  special_ad_categories  text[] not null default '{}',
  raw_spec               jsonb,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
create index campaigns_client_id_idx on campaigns (client_id);

-- ── Hierarquia Meta: ad_sets ─────────────────────────────────────────────────
create table ad_sets (
  id                     uuid primary key default gen_random_uuid(),
  campaign_id            uuid not null references campaigns (id) on delete cascade,
  meta_ad_set_id         text unique,
  name                   text not null,
  optimization_goal      text,
  billing_event          text,
  destination_type       text,
  daily_budget_cents     bigint check (daily_budget_cents >= 0),
  targeting              jsonb,
  advantage_audience     boolean not null default false,
  advantage_placements   boolean not null default false,
  status                 entity_status not null default 'PAUSED',
  raw_spec               jsonb,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
create index ad_sets_campaign_id_idx on ad_sets (campaign_id);

-- ── Criativo: generated_images (origem das imagens dos criativos) ────────────
create table generated_images (
  id                  uuid primary key default gen_random_uuid(),
  client_id           uuid references clients (id) on delete set null,
  storage_bucket      text not null,
  storage_path        text not null,
  width               integer check (width > 0),
  height              integer check (height > 0),
  model               text,
  prompt              text,
  aspect              text,
  cost_usd_estimate   numeric(10, 4),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (storage_bucket, storage_path)
);
create index generated_images_client_id_idx on generated_images (client_id);

-- ── Criativo: creatives ──────────────────────────────────────────────────────
create table creatives (
  id                    uuid primary key default gen_random_uuid(),
  client_id             uuid not null references clients (id) on delete cascade,
  meta_creative_id      text unique,
  headline              text,
  primary_text          text,
  description           text,
  call_to_action_type   text,
  link_url              text,
  image_url             text,
  page_id               text,
  generated_image_id    uuid references generated_images (id) on delete set null,
  raw_spec              jsonb,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create index creatives_client_id_idx on creatives (client_id);
create index creatives_generated_image_id_idx on creatives (generated_image_id);

-- ── Hierarquia Meta: ads ─────────────────────────────────────────────────────
create table ads (
  id                uuid primary key default gen_random_uuid(),
  ad_set_id         uuid not null references ad_sets (id) on delete cascade,
  creative_id       uuid references creatives (id) on delete set null,
  meta_ad_id        text unique,
  name              text not null,
  effective_status  text,
  status            entity_status not null default 'PAUSED',
  raw_spec          jsonb,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index ads_ad_set_id_idx on ads (ad_set_id);
create index ads_creative_id_idx on ads (creative_id);

-- ── updated_at triggers ──────────────────────────────────────────────────────
create trigger set_updated_at before update on clients
  for each row execute function set_updated_at();
create trigger set_updated_at before update on campaigns
  for each row execute function set_updated_at();
create trigger set_updated_at before update on ad_sets
  for each row execute function set_updated_at();
create trigger set_updated_at before update on generated_images
  for each row execute function set_updated_at();
create trigger set_updated_at before update on creatives
  for each row execute function set_updated_at();
create trigger set_updated_at before update on ads
  for each row execute function set_updated_at();

-- ── RLS deny-by-default (enable sem policy ⇒ só service_role acessa) ─────────
alter table clients          enable row level security;
alter table campaigns        enable row level security;
alter table ad_sets          enable row level security;
alter table generated_images enable row level security;
alter table creatives        enable row level security;
alter table ads              enable row level security;
