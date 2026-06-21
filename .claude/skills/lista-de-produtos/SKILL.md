---
name: lista-de-produtos
description: Lista os produtos de um cliente a partir dos briefs versionados em materiais-das-empresas/<cliente>/produtos/*.json. Use para escolher qual produto anunciar.
allowed-tools: Bash, Read
---

# lista-de-produtos

Skill headless read-only. Lê os briefs de produto (catálogo como arquivos — ADR-0014) de um cliente.

## Entrada

- `cliente` (slug). Se não informado no prompt, use `cliente-exemplo` como padrão.

## Passos

1. Execute (troque o slug conforme o pedido):

   ```bash
   node --env-file=.env.local scripts/list-catalog.mjs --kind products --client cliente-exemplo
   ```

2. Resuma a saída JSON: **slug · nome · tipo · preço (em reais) · landing**. Converta
   `price_cents` ÷100. Se `count` for 0, diga que não há briefs para o cliente e aponte o diretório
   `.claude/materiais-das-empresas/<cliente>/produtos/`.

Não escreve nada. Sem `AskUserQuestion`.
