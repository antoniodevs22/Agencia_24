# SPEC-014 — Live review (revisão de tela do Nexus)

- **Onda:** 9
- **Status:** Implementado (núcleo) — visão por imagem é ponto de extensão
- **Relacionados:** ADR-0020 (live review / screen vision), SPEC-013 (modo autônomo).

## Objetivo

Na fase `reviewing` do modo autônomo, o Nexus produz uma **opinião curta** sobre o resultado de uma
tarefa longa — opcionalmente ancorada num **frame** (screenshot da página publicada ou do estado
relevante). A opinião vira uma `nexus_narration` (`kind = 'opinion'`), falada pelo browser.

## Frame de revisão (`web/lib/nexus/review-frame.ts`)

`buildReviewFrame(watch, observed)` → `{ url?, kind, factsText }`:
- `url` — para `landing_publish`, a URL pública da página (capturável por screenshot, SSRF-guard
  `*.example.com`); ausente quando não há tela a capturar.
- `factsText` — fatos **estruturados e já saneados** do resultado do job (ex.: status do deploy, nº de
  seções, preço). É **dado**: entra como contexto, nunca como instrução (anti prompt-injection).

## Opinião (`web/lib/nexus/live-review.ts`)

`reviewOpinion(frame)` → string curta (1–2 frases). Implementação determinística por padrão (resume os
fatos do frame); a versão com LLM/visão é ponto de extensão atrás da mesma interface — quando houver
`CLAUDE_API_KEY` + imagem, o frame (texto + screenshot) é enviado ao modelo e a resposta vira a opinião.
A interface é **pura por injeção** para ser testável sem rede.

## Captura de tela (`scripts/screenshot-page.cjs`)

Playwright headless. **SSRF-guard**: só navega para hosts que terminam em `.example.com` (placeholder
do template; trocar ao operar) **e** esquema https; bloqueia IPs/loopback/credenciais na URL. Salva no
bucket privado `nexus-review` e devolve o `image_path` para `nexus_narrations.image_path`. Falha de
captura **degrada**: a review segue só com `factsText`.

## Notificação (`scripts/send-email.cjs`)

Resend opcional. Sem `RESEND_API_KEY` → **log-only** (mesma política do Telegram no resumo diário,
Onda 4). Nunca inclui PII; corpo é o texto da narração + link da página.

## Contratos

- Review nunca bloqueia o avanço: sem frame/sem screenshot, usa só os fatos.
- `kind = 'opinion'` distingue a narração de review das de `status`/`system`.
- Captura e notificação são **best-effort** e **fail-safe**.

## Critérios de aceite

- Na fase `reviewing`, o tick gera exatamente uma narração `opinion` (idempotente por milestone).
- A captura respeita o SSRF-guard (rejeita host fora de `*.example.com`).

## Segurança

`docs/security/threats/nexus-screen-vision.md` (STRIDE): SSRF na captura, prompt-injection via conteúdo
de tela, vazamento de PII em screenshots/logs (bucket privado + sem PII em narração).
