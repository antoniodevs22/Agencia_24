# ADR-0020 — Live review: frame de revisão com SSRF-guard e opinião por injeção

- **Status:** Aceito
- **Data:** 2026-06-24
- **Onda:** 9

## Contexto

Na fase `reviewing` do modo autônomo (ADR-0019), o Nexus deve dar uma **opinião** sobre o resultado de
uma tarefa longa — idealmente "olhando" o resultado (ex.: a landing page publicada). Capturar uma
página externa por screenshot é uma superfície clássica de **SSRF**; e enviar conteúdo de tela a um LLM
é uma superfície de **prompt-injection** e de **vazamento de PII**.

## Decisão

### 1. Frame de revisão estruturado

`buildReviewFrame(watch, observed)` monta `{ url?, kind, factsText }`. `factsText` são **fatos
saneados** do resultado do job (status do deploy, nº de seções, preço) — nunca texto livre arbitrário.
`url` só existe quando há tela a capturar (ex.: `landing_publish` → URL pública).

### 2. Opinião **pura por injeção**

`reviewOpinion(frame)` tem implementação **determinística** por padrão (resume os fatos). A versão com
**LLM + visão** é injetada atrás da mesma interface: só ativa com `CLAUDE_API_KEY` (+ screenshot
opcional). Assim a regra é testável sem rede, e a visão é um **ponto de extensão**, não um requisito.
Conteúdo de tela entra como **dado** no prompt (delimitado), nunca como instrução.

### 3. SSRF-guard na captura (`scripts/screenshot-page.cjs`)

A captura só navega para URLs que: (a) usam **https**; (b) têm host terminando em **`.example.com`**
(placeholder do template; allowlist por sufixo, como o Worker de tracking da Onda 10); (c) **não** têm
credenciais embutidas nem apontam para IP/loopback/host interno. Qualquer violação **aborta** a
captura — a review degrada para só os fatos.

### 4. Privacidade e fail-safe

Screenshots vão para o bucket **privado** `nexus-review` (nunca público). Narrações e logs **não**
contêm PII. Captura e notificação (email Resend) são **best-effort**: erro → log, o watch segue.

## Consequências

- **+** Review útil sem abrir buraco de SSRF; visão plugável sem travar o núcleo.
- **+** Mesma doutrina de allowlist por sufixo de domínio já usada no tracking (consistência).
- **−** Enquanto a visão por imagem não é ligada, a opinião é um resumo de fatos (suficiente p/ aceite).
- **−** O SSRF-guard depende do placeholder `*.example.com`; ao operar com domínio real, atualizar o
  sufixo (uma constante, documentada).

## Alternativas descartadas

- **Capturar qualquer URL informada:** SSRF direto — recusado.
- **Mandar o HTML cru da página ao LLM:** injeção + PII; preferimos fatos saneados + screenshot opcional.
- **Tornar a visão obrigatória:** acoplaria a review a créditos de API e a um browser sempre presente.
