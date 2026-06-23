---
name: activate-campaign-cliente-exemplo
description: Ativa (PAUSED → ACTIVE) uma campanha do cliente-exemplo na Meta — a ÚNICA ação que gera GASTO REAL. Revalida cliente/PAUSED/teto e aborta por padrão na dúvida; só liga o que passa no preflight. Use para colocar uma campanha no ar.
---

# activate-campaign-cliente-exemplo

Skill headless que coloca **uma campanha PAUSED no ar** para o `cliente-exemplo`. É a **única**
operação da agência que gera **gasto real** — por isso roda em **duas fases** com revalidação de
segurança e **aborta por padrão na dúvida** (SPEC §11). Sem `AskUserQuestion`
(`--dangerously-skip-permissions`).

## Ferramentas necessárias

- `Bash` (scripts de guard/commit, via REST) e o **MCP `mcp-meta-ads`** (única via para a Meta — não
  há token Meta em env). Se o MCP da Meta não estiver conectado, **pare**: sem ele não há como ligar.

## Invariantes (não negociáveis)

- **Só liga o que passou em TODAS as validações** (cliente correto, campanha PAUSED, dentro do teto,
  campanha não-vazia). Qualquer dúvida → **NO-GO**, não toca a Meta.
- **Idempotente:** campanha já ACTIVE não é reativada (o guard reprova `status != PAUSED`).
- **Ordem obrigatória:** `preflight` (GO/NO-GO) → ligar na Meta (MCP) → `commit` (espelha no banco +
  loga `action=activate`). Nunca pule o preflight; nunca ligue na Meta sem GO.
- Persistência **via REST** (scripts), **nunca** via MCP do Supabase.

## Fluxo

1. **Preflight (guard server-side).** Revalida tudo lendo o banco. Sai `0` (GO) ou `2` (NO-GO):

   ```bash
   node --env-file=.env.local scripts/activate-campaign.mjs \
     --phase preflight --client cliente-exemplo --campaign <META_CAMPAIGN_ID>
   ```

   Leia o JSON `{ ok, reasons, targets }`. **Se `ok=false`, PARE** e reporte os `reasons` — não
   chame a Meta. Se `ok=true`, use `targets` (campaign + ad_sets + ads) como a lista a ligar.

2. **Ligar na Meta (via `mcp-meta-ads`), só com GO.** Para cada id em `targets`, ative a entidade
   (campanha, ad sets e ads) com a tool de update do connector, `status: ACTIVE`. Se a Meta recusar
   qualquer entidade (ex.: conta sem método de pagamento), **não** rode o commit: reporte o erro.

3. **Commit (espelha no banco).** Só **depois** do sucesso na Meta, reespelhe o estado e audite. O
   script **reexecuta o guard** antes de gravar (defesa em profundidade) e grava
   `operation_logs action=activate`:

   ```bash
   node --env-file=.env.local scripts/activate-campaign.mjs \
     --phase commit --client cliente-exemplo --campaign <META_CAMPAIGN_ID>
   ```

## Saída

Reporte: veredito do preflight (GO/NO-GO + reasons), o que foi ligado na Meta (campaign/ad_sets/ads),
o resultado do commit (status ACTIVE espelhado) e o caminho do manifest. Se o preflight reprovar,
reporte **NO-GO** com os motivos e **não** faça nada na Meta.
