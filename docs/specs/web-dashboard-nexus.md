# Spec — Dashboard web (Vercel / Next.js 15) + auth

> **Onda 6.** Fonte do *o quê*: SPEC-000 §8 (Onda 6) e §10. Decisões: ADR-0005 (dashboard) e
> ADR-0006 (auth). O assistente de voz **Nexus** entra na Onda 7 — aqui ficam só as fundações
> (layout, gate, serviços de leitura) sobre as quais ele será montado.

## Objetivo

O operador, autenticado, vê **clientes, campanhas, análises, funil e logs** lidos do Supabase
**server-side** (RLS fechada ao browser), atrás de um gate de sessão com headers de segurança.

## Arquitetura (camadas)

```
app/** (Server/Client Components)         ← presentation
  └─ lib/services/* (clients, campaigns, analyses, funnel, jobs)  ← application
       └─ lib/supabase.ts (REST + service_role, server-only)      ← infrastructure
middleware.ts  ← gate de sessão + headers de segurança (toda request)
app/api/[[...route]]/route.ts (Hono)  ← auth (login/logout) + endpoints JSON
```

## Componentes (arquivos)

| Arquivo | Papel |
|---|---|
| `lib/env.ts` | Validação Zod (lazy) das envs do servidor; getters tipados. |
| `lib/supabase.ts` | Cliente REST server-only (select/rpc/insert) com `SUPABASE_SECRET_KEY`. |
| `lib/auth.ts` | Hash SHA-256, comparação em tempo constante, sign/verify do JWT (jose), cookie. |
| `lib/ratelimit.ts` | Sliding window por IP (Upstash) p/ login; fail-open só no rate limit. |
| `lib/security.ts` | Geração de nonce + montagem dos headers de segurança/CSP. |
| `lib/services/*.ts` | Leituras tipadas por domínio (server-side). |
| `middleware.ts` | Gate de sessão + headers em toda resposta; injeta `x-nonce`. |
| `app/api/[[...route]]/route.ts` | Hono: `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/me`. |
| `app/login/page.tsx` | Formulário de login (client) → `/api/auth/login`. |
| `app/page.tsx` | Overview (clientes + últimos jobs/análises). |
| `app/analyses/page.tsx` · `app/funnel/page.tsx` · `app/landing-pages/page.tsx` · `app/clients/[slug]/page.tsx` | Páginas de dados (Server Components, `force-dynamic`). |

## Contratos de segurança (Regra de Segurança)

1. **Ordem** em toda rota protegida/handler: `auth → authz → validação (Zod) → lógica`.
2. **Leituras server-side**: o browser nunca recebe `SUPABASE_SECRET_KEY` nem fala com o banco.
   `lib/supabase.ts` e `lib/env.ts` são `import 'server-only'`.
3. **Headers em toda resposta** (middleware): HSTS, **CSP por nonce**, X-Content-Type-Options=nosniff,
   X-Frame-Options=DENY, Referrer-Policy=strict-origin-when-cross-origin.
4. **Rate limit** no `POST /api/auth/login` (Upstash, por IP).
5. **Login**: rate limit → (Turnstile se configurado) → Zod do body → senha (hash, tempo constante)
   → cookie `httpOnly`+`Secure`+`SameSite=Lax`. Mensagem de erro genérica (não revela a etapa).
6. **Sem PII em log**; nunca logar a senha nem o token.

## Contrato de escrita (preparação p/ Nexus — Onda 7)

`lib/services/jobs.ts` expõe `enqueueJob({client_id, skill, kind, args})` que **só insere** em
`agent_jobs` (`status:'pending'`) — o dashboard nunca executa skill. O índice único parcial do banco
barra duplicados. As tools de voz do Nexus (Onda 7) usarão este serviço com confirmação em dois turnos
e allowlist `slug→skill`.

## Critérios de aceite (Onda 6)

1. `cd web && npm install && npm run lint && npm run typecheck && npm run build` — **verdes**.
2. Login com a senha correta cria a sessão; rota protegida sem sessão → redireciona a `/login`.
3. A overview renderiza o seed `cliente-exemplo` (leitura server-side real, no diretório com `.env.local`).
4. Toda resposta carrega os headers de segurança; CSP usa nonce.
5. `POST /api/auth/login` é rate-limited.

> **Fora do gate de código:** deploy na Vercel e `DASHBOARD_PASSWORD`/`AUTH_SECRET` reais
> (gerar conforme `.env.example`) — passo de operação (NOTES §5/§6).
