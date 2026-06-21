# ADR-0002 — Schema de persistência no Supabase Postgres

- **Status:** Aceito
- **Data:** 2026-06-21
- **Onda:** 1

## Contexto

Os três planos do sistema (dashboard Vercel, runner Fly.io, e o próprio banco) são **decoplados e
se comunicam exclusivamente via banco** — não há webhook nem HTTP entre eles. Logo, o schema do
Postgres **é o contrato de integração**, não um mero detalhe de armazenamento. Precisamos de uma
fonte da verdade única, versionada e reprodutível, segura por padrão, capaz de servir uma fila de
trabalho concorrente e uma trilha de auditoria append-only.

## Decisão

Vamos modelar **todo** o domínio (SPEC-000 §6) como **migrations SQL versionadas** em
`supabase/migrations/`, aplicadas por `supabase db reset`. Princípios fixos:

- **RLS habilitado deny-by-default em todas as tabelas**, sem nenhuma policy: só o `service_role`
  (que ignora RLS) acessa. O browser nunca fala direto com o banco; dashboard e skills leem/escrevem
  server-side via `SUPABASE_SECRET_KEY`.
- **Dinheiro sempre em inteiro de centavos**; **IDs externos da Meta em `text`**; payload cru
  preservado em `raw_spec jsonb`.
- **Trigger `set_updated_at()`** em toda tabela mutável; tabelas de log/evento são **append-only**.
- Migrations particionadas por domínio (enums/helpers → conta/hierarquia → analytics/landing →
  fila/auditoria → RPCs/buckets → seed), em ordem cronológica, para leitura e revisão incrementais.

## Consequências

- **Mais fácil:** reproduzir o banco do zero (`db reset`), revisar mudanças em PR, raciocinar sobre
  segurança (deny-by-default é o default literal), e evoluir o schema onda a onda.
- **Mais difícil:** qualquer acesso passa obrigatoriamente pelo `service_role` — não há atalho de
  browser direto ao banco (intencional). Mudanças de schema exigem nova migration (nunca editar uma
  migration já aplicada/commitada).
- **Risco:** esquecer RLS em uma tabela nova a exporia. Mitigação: `enable row level security` é
  parte do checklist de toda tabela e é verificável (select como anon deve falhar).

## Alternativas consideradas

- **ORM com migrations geradas (Prisma/Drizzle)** — descartado nesta camada: o banco é o contrato
  entre planos heterogêneos (bash no runner, TS no dashboard); SQL puro é a lingua franca e evita
  acoplar o schema a um runtime específico. ORMs podem consumir o schema depois, do lado TS.
- **Policies de RLS por usuário** — desnecessário: não há acesso multi-tenant de browser; o único
  cliente do banco é server-side com `service_role`. Deny-by-default sem policy é mais simples e
  mais seguro.
