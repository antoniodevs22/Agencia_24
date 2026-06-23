# ADR-0006 — Auth do dashboard: senha (hash) + cookie JWT + middleware como gate

- **Status:** Aceito
- **Data:** 2026-06-23
- **Onda:** 6

## Contexto

O dashboard é de **um operador** (single-tenant interno), não um produto multiusuário. Precisa de
uma barreira simples mas correta: ninguém sem credencial vê dados ou enfileira jobs. Requisitos da
Regra de Segurança: ordem `auth → authz → validação → lógica`; segredos fora do código; headers de
segurança em toda resposta; rate limit no endpoint público de login; sem PII em log.

## Decisão

**Senha única → cookie de sessão JWT assinado, com o `middleware.ts` como gate de toda rota.**

- **Senha:** o operador envia a senha; o servidor calcula **SHA-256** e compara, em **tempo
  constante**, com `DASHBOARD_PASSWORD` (que guarda o *hash*, nunca a senha). Sem senha em texto no
  env nem no código.
- **Sessão:** ao acertar, assinamos um **JWT HS256 (jose)** com `AUTH_SECRET` (≥32 bytes), `exp` 7d,
  e o gravamos num cookie **`httpOnly` + `Secure` + `SameSite=Lax`** (`session`). O browser não lê o
  conteúdo; o servidor verifica a assinatura.
- **Gate no `middleware.ts`:** roda em toda request; rotas protegidas exigem cookie de sessão válido
  (senão → `/login`). `/login` e `/api/auth/login` são públicas. O middleware também injeta os
  **headers de segurança** (HSTS, CSP por **nonce**, X-Content-Type-Options, X-Frame-Options,
  Referrer-Policy) em toda resposta.
- **Rate limit no login:** `lib/ratelimit.ts` (Upstash Redis, sliding window por IP) protege
  `/api/auth/login` de brute force; **degrada para permitir** se o Redis estiver indisponível
  (fail-open só no rate limit, nunca na auth) e loga o fato.
- **Turnstile opcional:** se `CLOUDFLARE_TURNSTILE_SECRET_KEY` existir, o login valida o token
  Turnstile; ausente, pula (dev). Nunca confia em flag do cliente para isso.

Ordem do handler de login: **rate limit → (Turnstile) → validação Zod do body → verificação da
senha → emissão do cookie**. Falha em qualquer etapa não vaza qual etapa falhou.

## Consequências

- **Mais fácil:** sem tabela de usuários nem provedor externo; o gate é um único arquivo; o JWT é
  stateless (sem store de sessão). Edge-compatible (jose + Web Crypto) → middleware rápido.
- **Mais difícil:** rotação de `AUTH_SECRET` invalida todas as sessões (aceitável para 1 operador);
  troca de senha exige recalcular o hash (`.env.example` documenta o comando).
- **Risco:** vazamento de `AUTH_SECRET` permitiria forjar sessão. Mitigação: segredo só em
  `fly`/Vercel env, `httpOnly` impede roubo via XSS, CSP por nonce reduz XSS.

## Alternativas consideradas

- **NextAuth/Auth.js:** overkill para senha única; traz adapters/providers que não usamos.
- **Cookie de sessão opaco + store no Redis:** adiciona I/O por request; o JWT assinado já é
  íntegro e barato, e 1 operador não justifica revogação granular.
- **Basic Auth no edge:** sem logout limpo, sem rate limit fácil, credencial reenviada a cada
  request. Rejeitado.
