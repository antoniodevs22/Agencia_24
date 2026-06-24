# ADR-0023 — CI/CD com GitHub Actions: gate obrigatório + deploy declarativo

- **Status:** Aceito
- **Data:** 2026-06-24
- **Onda:** 11

## Contexto

Até a Onda 10 a verificação era manual (`lint`/`typecheck`/`test`/`build` rodados à mão). Para
produção o SPEC (§12) exige: **CI verde obrigatório para merge**, **cobertura mínima** em
`domain/application`, **varredura de segredos** no diff e **deploy** do dashboard (Vercel) e do runner
(Fly). O repo é um **monorepo npm workspaces** (`web`, `packages/*`, `worker/*`) com testes na raiz
(Vitest) e build próprio do `web` (Next).

## Decisão

### 1. `ci.yml` — gate obrigatório

Em `pull_request` e `push`: `npm ci` na raiz → `npm run lint` → `npm run typecheck` → `npm test` com
**coverage** (v8) e thresholds → `web`: `lint`/`typecheck`/`build` → **secret scan (gitleaks)**. Um
único workflow, jobs encadeados. Marcado como **required check** na branch protection do `main` (passo
de operação no GitHub) — sem CI verde, sem merge.

### 2. Cobertura escopada às libs puras

A pirâmide (SPEC §11) concentra unit em lógica pura (`scripts/lib/*`, `packages/lp-render/src/*`,
`web/lib/nexus/*` puros). O coverage do Vitest é **escopado por `include`** a esses módulos e tem
threshold — evita penalizar UI/infra (que têm teste de integração/e2e, não unit) e ainda assim
**falha o CI** se a lógica de negócio regredir.

### 3. `deploy.yml` — declarativo e gated por secrets

Em `push` no `main` (após CI): job Vercel (`vercel deploy --prod`) e job Fly (`flyctl deploy`). Cada
job só roda se o secret correspondente (`VERCEL_TOKEN` / `FLY_API_TOKEN`) existir — assim o template
**não quebra** sem credenciais (os jobs são pulados) e **liga sozinho** quando o operador adiciona os
secrets. Segredos só via GitHub Secrets; nunca no repo.

### 4. `gitleaks` + `.env.example` allowlistado

O scan roda no diff. O `.env.example` é **rastreado de propósito** (documenta as chaves, sem valores) e
entra na **allowlist** do `.gitleaks.toml`; `.env.local` é gitignored. Resultado esperado: diff sem
segredos (critério §12.6).

### 5. `vercel.json` — crons declarativos

Cron da Vercel pinga `GET /api/health` (liveness) num horário fixo; headers/segurança do dashboard
declarados. Os crons de **operação** (skills, polls) seguem no runner Fly (supercronic, ADR-0001) — o
cron da Vercel é só monitor/liveness, não duplica a fila.

## Consequências

- **+** Merge protegido por verificação automática reprodutível; regressão de lógica barra o CI.
- **+** Deploy "liga quando há secret" — template funciona sem credenciais, produção com elas.
- **+** Segredos varridos a cada diff; `.env.example` continua útil sem virar achado.
- **−** Thresholds de coverage exigem manutenção ao evoluir as libs (aceito: é o ponto da pirâmide).
- **−** `npm ci` no monorepo instala tudo (web inclusive) no CI — custo de tempo aceitável para o gate.

## Alternativas descartadas

- **Deploy sempre (sem gate de secret):** quebraria o CI de quem clona o template sem credenciais.
- **Coverage global em tudo:** falharia por causa de UI/infra sem unit; preferimos escopo nas libs.
- **Dois pipelines separados por pacote:** complexidade desnecessária para o tamanho atual do repo.
