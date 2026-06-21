-- Migration 0006 — Seed do cliente-exemplo
-- SPEC-000 §6. Uma linha em clients para o placeholder 'cliente-exemplo' (ver CLAUDE.md).
-- ad_account_id fica NULL (placeholder vincula-se via materiais reais depois). Idempotente.

insert into clients (slug, name, default_landing_url, daily_budget_cap_cents, currency, materials_path)
values (
  'cliente-exemplo',
  'Cliente Exemplo',
  'https://cliente-exemplo.example.com',
  5000,
  'BRL',
  '.claude/materiais-das-empresas/cliente-exemplo'
)
on conflict (slug) do nothing;
