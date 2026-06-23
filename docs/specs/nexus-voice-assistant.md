# Spec — Assistente de voz Nexus (SPEC-016) — Onda 7

- **Status:** Implementado (núcleo seguro + voz degradável) · validação live do contrato de fila + loop por stubs · aceite de voz real pendente de chaves/operação
- **Onda:** 7
- **ADRs:** [0018](../adr/0018-assistente-de-voz-nexus.md) · [0009](../adr/0009-fila-agent-jobs-por-polling.md) · [0006](../adr/0006-auth-dashboard.md)

## Objetivo

Falar/escrever com o sistema no dashboard: o Nexus **lê** o estado real e **propõe** ações que só são
executadas após **confirmação humana em dois turnos**, sempre via `agent_jobs` (o dashboard nunca
roda skill). Injeção de prompt na fala/tela é tratada como dado.

## Escopo (entregáveis)

- **`web/lib/nexus/`:** `skills.ts` (allowlist intent→slug + validação de args — puro), `confirm.ts`
  (token de confirmação assinado), `prompt.ts` (system prompt anti-injection), `anthropic.ts`
  (Messages API via fetch), `tools.ts` (catálogo + execução das leituras), `loop.ts` (orquestração
  pura por injeção), `chat.ts` (fiação real), `memory.ts` (sanitização de histórico — puro),
  `stt.ts`/`tts.ts` (voz opcional, degradável).
- **`web/components/nexus/`:** `NexusWidget.tsx` (voz + texto + confirmação), `useVoice.ts` (hook de
  captura/pipeline com auto-stop por VAD), `Visualizer.tsx`, `vad.ts` (helpers puros).
- **Endpoints Hono** em `app/api/[[...route]]/route.ts`: `POST /api/nexus/{chat,confirm,stt,tts}` +
  `GET /api/nexus/narrations`. Widget montado no layout do grupo `(dashboard)`.
- **Env:** `getNexusEnv()` (lazy, separado do dashboard): `CLAUDE_API_KEY` (obrig.), `NEXUS_MODEL`
  (default `claude-sonnet-4-6`), `OPENAI_API_KEY`/`ELEVENLABS_*` (opcionais).

## Contratos

- **Leitura direta; escrita só enfileira** `agent_jobs` (kind do enum), com **confirmação em dois
  turnos** via **token assinado** (nunca `confirm=true` livre).
- **Allowlist server-side intent→slug** (`resolveNexusAction`): texto livre nunca vira nome de skill;
  args com **charset restrito**; cliente por allowlist.
- **Anti prompt-injection:** conteúdo é dado; a arquitetura garante que mesmo uma proposta induzida
  exige aprovação humana.
- **Ordem** (Regra de Segurança): auth (middleware) → validação Zod → lógica. Fronteira valida
  fala/histórico (entrada hostil) antes de virar prompt.
- **Voz degradável:** sem STT/TTS, endpoints respondem 501 e a UI usa texto.
- **Modelo via fetch cru** (sem SDK), `NEXUS_MODEL` configurável.

## Critérios de aceite

- [x] "analisar cliente-exemplo" → o loop usa tool de leitura e retorna métricas reais (validado por
      stub do contrato; leituras usam os serviços já validados em ondas anteriores).
- [x] "criar campanha" → exige confirmação e então cria **uma linha em `agent_jobs`** que o runner
      **claima** (validado live no remoto: insert pending → `claim_agent_job` → claimed; índice único
      parcial barra duplicado; cleanup).
- [x] Injeção de prompt na fala é tratada como dado: a escrita nunca executa sem o token humano
      (garantido por arquitetura + teste do loop: tool desconhecida recusada, propose vira pending).
- [x] lint/typecheck verdes (raiz + `web/`); **`next build` verde**; testes verdes (47 no total: +9 —
      allowlist, sanitização de histórico, VAD, contrato do loop por stubs).
- [ ] **Aceite de voz real (operação):** STT Whisper + TTS ElevenLabs + wake-word exigem chaves
      (vazias hoje) e o browser. O teste dinâmico do LLM foi **mockado** por stubs (sem créditos de
      API); o caminho de fila foi validado live.

## Fora de escopo nesta onda

Wake-word (Picovoice) e visão por captura de tela — chaves vazias e sem validação headless; `lib/nexus`
deixa o ponto de extensão. VAD por silêncio já entra no hook.

## Validação (2026-06-23)

- **Fila (live, remoto):** uma ação `create_traffic` confirmada gera `agent_jobs` pending com
  `skill=create-traffic-cliente-exemplo-campaign`/`kind=create`/`args`; 2º job ativo do mesmo
  `(client_id,kind)` é rejeitado (idempotência); `claim_agent_job` reivindica (status `claimed`);
  cleanup ok.
- **Loop (stub, sem rede):** round-trip de tool de leitura; `propose_action` vira confirmação e a
  escrita **nunca** executa; tool fora do catálogo é recusada. (Chamada real ao LLM adiada por falta
  de créditos.)
