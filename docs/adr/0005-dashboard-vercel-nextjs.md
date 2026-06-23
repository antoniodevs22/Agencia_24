# ADR-0005 — Dashboard na Vercel com Next.js 15 (App Router) + leituras server-side

- **Status:** Aceito
- **Data:** 2026-06-23
- **Onda:** 6

## Contexto

O operador humano supervisiona a agência por um dashboard: vê clientes, campanhas, análises, funil
e logs, e (Onda 7) fala com o Nexus. Restrições estruturais do projeto:

1. **Comunicação entre planos só via banco** (SPEC §1): o dashboard **lê** o Supabase e **enfileira**
   trabalho em `agent_jobs`; nunca chama o runner direto.
2. **RLS deny-by-default** (SPEC §6): o browser **nunca** fala direto com o Postgres. Só o
   `service_role` acessa, e ele é segredo — logo, toda leitura é **server-side**.
3. Deploy gerenciado, região perto do banco (sa-east-1) → **Vercel `gru1`**.

## Decisão

**Next.js 15 (App Router) hospedado na Vercel.** As páginas de dados são **Server Components** que
chamam serviços em `lib/services/*`, os quais leem o Supabase via **REST + `SUPABASE_SECRET_KEY`**
(`lib/supabase.ts`, server-only). O browser recebe só HTML/JSON já filtrado — nunca a chave nem
acesso ao banco.

- **Camadas:** `app/` (presentation) → `lib/services/*` (application) → `lib/supabase.ts`
  (infrastructure). Dependências apontam pra dentro (Regra de Estilo).
- **API via Hono** num único catch-all route handler `app/api/[[...route]]/route.ts` — auth
  (login/logout) e endpoints JSON. Hono dá roteamento tipado e middlewares enxutos.
- **Páginas de dados são `dynamic = 'force-dynamic'` + `runtime = 'nodejs'`:** os dados são sempre
  frescos (não faz sentido SSG de métricas) e o build **não** precisa de segredos (não há fetch em
  build time). Isso mantém `next build` verde sem `.env`.
- **Env validada por Zod** (`lib/env.ts`), **lazy** (na primeira leitura em runtime, não no import) —
  para o build passar sem credenciais e ainda falhar cedo e claro em runtime se faltar algo.
- **Estilo:** Tailwind CSS v4 (`@tailwindcss/postcss`); UI própria enxuta (shadcn/ui pode entrar
  depois — não é requisito do aceite da onda).

Auth e headers de segurança: ADR-0006.

## Consequências

- **Mais fácil:** uma origem para SSR + API; segredo do banco nunca sai do servidor; revalidação
  trivial (cada request relê). Boundary clara presentation→application→infrastructure.
- **Mais difícil:** tudo é server-render (sem cache estático das métricas) — custo de função por
  request; mitigável com cache/ISR seletivo depois.
- **Risco:** um Server Component que vaze a chave para o client bundle quebraria o modelo.
  Mitigação: `lib/supabase.ts` e `lib/env.ts` são **server-only** (`import 'server-only'`); o cliente
  só vê componentes marcados `'use client'` que não importam essas libs.

## Alternativas consideradas

- **SPA + Supabase JS no browser com RLS por policies:** exigiria abrir policies de leitura
  (contraria deny-by-default) e expor `anon`/JWT; mais superfície e governança. Rejeitado.
- **Backend separado (Hono/Express próprio):** mais infra para manter; a Vercel já roda o Hono
  dentro do route handler do Next, sem servidor extra.
- **Remix/SvelteKit:** equivalentes, mas o ecossistema do projeto (Nexus, componentes de voz na
  Onda 7) já assume React/Next.
