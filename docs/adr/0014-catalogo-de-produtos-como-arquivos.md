# ADR-0014 — Catálogo de produtos como arquivos versionados

- **Status:** Aceito
- **Data:** 2026-06-21
- **Onda:** 2

## Contexto

Cada cliente tem um ou mais produtos (curso, workshop) com brief: promessa, dores, objeções,
provas, oferta e diretrizes de criativo. As skills de tráfego/landing precisam desse brief como
entrada. Onde ele mora: no banco (`products`, ADR-0016) ou em arquivos no repo?

## Decisão

O **brief é fonte da verdade como arquivo versionado** em
`.claude/materiais-das-empresas/<cliente>/produtos/<slug>.json` (+ `_cliente.json` para dados de
marca). A tabela `products` (ADR-0016) é um **espelho/índice** para o dashboard, não a origem.

- Arquivos são editados por humanos junto com logo/fotos/refs do cliente, revisados em PR e
  versionados — o que casa com "Docs as Code" e com material que já é arquivo (imagens).
- `lista-de-produtos` lê o diretório de briefs; `create-traffic-...` lê o `<slug>.json` para montar
  copy/criativos. Arquivos com prefixo `_` (ex.: `_cliente.json`) são metadados, não produtos.

## Consequências

- **Mais fácil:** brief versionado, revisável e ao lado dos materiais; nenhuma migração para mudar
  um texto de oferta; funciona offline e no runner sem rede.
- **Mais difícil:** quando o dashboard precisar listar produtos, é preciso sincronizar arquivo →
  tabela `products` (sync explícito numa onda futura), em vez de uma única fonte.
- **Risco:** divergência arquivo × tabela. Mitigação: a tabela é derivada; em conflito, o arquivo
  vence; o sync é idempotente por `(client_id, slug)`.

## Alternativas consideradas

- **Só no banco:** bom para o dashboard, ruim para edição humana junto dos materiais e para revisão
  em PR; exigiria editor antes de qualquer campanha.
- **Markdown livre:** legível, mas sem esquema — as skills precisam de campos estáveis. JSON dá
  contrato simples e parseável sem dependência.
