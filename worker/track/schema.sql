-- D1 (SQLite) — espelho NO-PII de eventos de landing ao edge. Aplicar: `npm run d1:init`.
-- Mesma forma de supabase.lp_events, sem PII: só flags has_email/has_phone, utm_*, country, value.
-- event_id é a chave de idempotência (re-envio do mesmo id é INSERT OR IGNORE → no-op).

create table if not exists lp_events (
  event_id        text primary key,
  landing_page_id text,
  event_type      text not null,
  utm_source      text,
  utm_medium      text,
  utm_campaign    text,
  utm_content     text,
  utm_term        text,
  country         text,
  value_cents     integer,
  currency        text,
  has_email       integer not null default 0,
  has_phone       integer not null default 0,
  created_at      text not null default (datetime('now'))
);

create index if not exists lp_events_created_at_idx on lp_events (created_at desc);
create index if not exists lp_events_landing_page_id_idx on lp_events (landing_page_id);
