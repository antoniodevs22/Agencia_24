# ADR-0013 — Design system da landing page: 17 seções + theme por tokens

- **Status:** Aceito
- **Data:** 2026-06-23
- **Onda:** 8

## Contexto

As landing pages precisam ser geradas por IA de forma **estruturada e consistente**, não como HTML
livre. Um redator-IA deve escolher entre blocos conhecidos e preencher campos previsíveis, para que
o resultado seja editável (Onda 9), serializável e visualmente coeso.

## Decisão

**Um catálogo fechado de 17 seções** (ADR-0017 `@template/lp-render` `SECTIONS`) cobrindo a anatomia
de uma página de resposta direta: `hero`, `social_proof`, `problem`, `solution`, `benefits`,
`features`, `how_it_works`, `testimonials`, `offer`, `bonus`, `guarantee`, `authority`, `urgency`,
`faq`, `lead_form`, `cta`, `footer`.

- Cada seção declara seus campos por **tipo**: texto (`text`), lista de texto (`list`) e config
  não-textual (`config`) — o serializer usa isso para separar i18n de estrutura.
- **Theme por tokens:** um `Theme` (cores, fontes, raio) vira **CSS custom properties**
  (`--lp-color-primary`, …) em `theme.css`. As seções consomem só as variáveis — trocar o tema não
  toca o markup.
- O `landing-page-architect` escolhe seções+config; o `lp-copywriter` preenche os textos.

## Consequências

- **Mais fácil:** geração previsível e validável; edição por seção (Onda 9) tem um schema; o visual é
  consistente por construção; A/B de tema é trocar tokens.
- **Mais difícil:** ofertas atípicas podem não caber nas 17 seções — expandir o catálogo exige tocar
  o pacote (decisão consciente: consistência > liberdade total).
- **Risco:** seções genéricas demais geram páginas “de template”. Mitigação: copy específica do brief
  + tema da marca.

## Alternativas consideradas

- **HTML/JSX livre gerado pela IA:** flexível, mas frágil para editar/serializar e propenso a
  inconsistência visual e a prompt-injection no markup.
- **Page builder visual (drag-and-drop):** fora de escopo headless; o operador supervisiona, não
  desenha.
