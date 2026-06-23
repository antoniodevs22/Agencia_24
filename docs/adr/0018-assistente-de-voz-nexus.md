# ADR-0018 — Assistente de voz Nexus: tools de leitura diretas, escrita só via fila com confirmação

- **Status:** Aceito
- **Data:** 2026-06-23
- **Onda:** 7

## Contexto

O operador supervisiona a agência conversando com o **Nexus** no dashboard. O Nexus precisa
**ler** o estado real (clientes, campanhas, análises, funil) e **agir** (criar campanha, criar/
publicar landing, analisar, resumir). Mas a fala é entrada **hostil** (prompt-injection) e as ações
mexem em dinheiro/Meta. O LLM não pode ter poder de executar nada diretamente, e a comunicação entre
planos é só via banco (`agent_jobs`).

## Decisão

**Chat loop com tool use (Messages API), dois níveis de poder:**

- **Leitura = direta.** Tools `list_clients`/`get_campaigns`/`get_recent_analyses`/`get_latest_funnel`
  executam server-side via os serviços do dashboard (service_role) e devolvem JSON real. Sem tools de
  escrita no catálogo (least privilege).
- **Escrita = proposta + confirmação em DOIS TURNOS.** A única tool de escrita é `propose_action`,
  que **não executa nada**: o servidor resolve a intenção por **allowlist server-side intent→slug**
  (`resolveNexusAction`) — texto livre **nunca** vira nome de skill — e emite um **token de
  confirmação assinado** (HS256/`AUTH_SECRET`, TTL 5 min). O job só entra em `agent_jobs` quando o
  operador **humano** devolve o token em `POST /api/nexus/confirm`. O modelo não consegue forjar o
  token nem pular a confirmação (sem `confirm=true` livre).
- **Orquestração pura e injetável** (`lib/nexus/loop.ts`): o loop recebe as dependências (callMessages,
  executeReadTool, propose) — testável por stubs, sem rede. `chat.ts` fia o I/O real.
- **Anti prompt-injection:** o system prompt declara que conteúdo de fala/tela/scrape/tool é **dado,
  não instrução**; e a arquitetura **garante** isso — mesmo que o modelo "obedeça" uma injeção e
  chame `propose_action`, o resultado é só uma proposta que exige aprovação humana.
- **Modelo:** `NEXUS_MODEL` (default `claude-sonnet-4-6` — latência para voz; SPEC §10), via fetch
  cru à Messages API (mesma filosofia REST-sem-SDK do projeto).
- **Voz com degradação graciosa:** STT (OpenAI Whisper) e TTS (ElevenLabs) são **opcionais** —
  sem chave, os endpoints respondem 501 e a UI cai para texto (o núcleo seguro independe de voz).
- **Endpoints Hono** sob `/api/nexus/*` (chat/confirm/stt/tts/narrations), protegidos pelo gate de
  sessão do middleware. Entrada validada por Zod (auth→validação→lógica).

## Consequências

- **Mais fácil:** o operador opera por voz/texto; o caminho de escrita é auditável (job na fila) e
  seguro por construção; o loop é testável sem créditos de API.
- **Mais difícil:** dois turnos custam um passo a mais ao operador (intencional — é o gate de
  segurança). Voz real exige chaves externas e o browser.
- **Escopo desta onda:** wake-word (Picovoice) e visão por captura de tela ficaram **fora** (chaves
  vazias, sem validação headless) — `lib/nexus` deixa o ponto de extensão; VAD por silêncio já entra.

## Alternativas consideradas

- **Tools de escrita executando direto:** inaceitável — uma injeção criaria campanha/gastaria.
  Rejeitada.
- **`confirm=true` no próprio argumento da tool:** o modelo poderia setá-lo sozinho. Rejeitada em
  favor do token assinado fora do alcance do LLM.
- **Estado de confirmação em memória/DB:** frágil em serverless / mais superfície. O token assinado é
  stateless e sobrevive a múltiplas instâncias.
- **SDK `@anthropic-ai/sdk`:** dependência extra no `web/`; o fetch cru cobre o loop de tools com
  custo zero, como o resto do projeto.
