# ADR-0022 — Observabilidade, tratamento global de erros e proteção de endpoints

- **Status:** Aceito
- **Data:** 2026-06-24
- **Onda:** 11

## Contexto

O sistema entra em produção com várias superfícies HTTP (dashboard + API Hono) e um runner headless.
Até a Onda 10, cada handler validava sua entrada e tratava seus próprios erros, e o rate limit existia
só no login. Para produção faltavam: (1) um **tratamento global de erros** que nunca vaze stack/PII ao
cliente mas registre o bastante para depurar; (2) **observabilidade** com correlation id ligando o que
o cliente vê ao que o servidor loga; (3) **rate limit** nas demais rotas de mutação/custo. Princípios
transversais (SPEC §11): segurança by design, NO-PII em logs, least privilege, fail-safe.

## Decisão

### 1. Logger estruturado NO-PII com `request_id`

`web/lib/observability/logger.ts` emite **JSON** com `level`, `request_id`, `msg` e campos extras
**passados por allowlist**. Um `redact()` remove e-mail/telefone/tokens antes de logar (defesa em
profundidade — a fonte já não deveria conter PII). É o único caminho de log da API.

### 2. Correlation id por request (middleware Hono)

Um middleware gera/propaga `x-request-id` (reusa o header de entrada se presente e seguro, senão um
UUID), guarda no contexto e **devolve em `X-Request-Id`**. Todo log e toda resposta de erro carregam
esse id — o operador correlaciona o ticket do usuário ao log do servidor sem precisar de PII.

### 3. `app.onError` + `app.notFound` globais

Qualquer exceção não tratada cai no `onError`: loga server-side (`request_id` + erro truncado, sem
PII) e responde `500 { error: 'internal_error', request_id }` — **sem stack, sem detalhe interno**.
`notFound` responde `404 { error: 'not_found' }`. Os handlers podem continuar retornando erros
específicos (400/401/403/409); o global é a rede de segurança.

### 4. Error boundaries do Next

`app/error.tsx` (segmento), `app/global-error.tsx` (raiz) e `app/not-found.tsx` dão UX consistente sem
vazar stack. `GET /api/health` é um liveness sem segredo/PII para cron/monitor.

### 5. Rate limit generalizado, fail-open só nele

`checkApiRateLimit(ip, bucket)` (mesma doutrina do login: sliding window Upstash, **fail-open com log**
quando o Upstash está ausente/indisponível) protege as rotas de mutação/custo (Nexus chat/confirm/stt/
tts, editor edit/publish, autonomous start). O fail-open vale **só** para o rate limit — auth e
validação nunca degradam.

## Consequências

- **+** Cliente nunca vê stack/PII; servidor correlaciona por `request_id`/`run_id`.
- **+** Superfícies de custo (LLM/STT/TTS/publish) protegidas contra abuso volumétrico.
- **+** Logs uniformes e auditáveis; base para métricas futuras.
- **−** Rate limit fail-open significa que, sem Upstash, o limite é só best-effort (a senha/validação
  seguem barrando); aceito e documentado (mesma decisão do login na Onda 6).
- **−** `request_id` de entrada é validado por charset (não confiar cegamente no header do cliente).

## Alternativas descartadas

- **Deixar cada handler tratar tudo:** repetição e risco de vazar stack; sem correlation id.
- **Logar o objeto de erro cru:** risco de PII/segredo no log; preferimos allowlist + redact.
- **Rate limit fail-closed:** uma falha do Upstash derrubaria o dashboard inteiro — pior que o abuso
  que evita (a auth continua protegendo).
