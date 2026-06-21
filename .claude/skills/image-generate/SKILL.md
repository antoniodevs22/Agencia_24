---
name: image-generate
description: Gera 1 imagem de criativo via OpenAI gpt-image-1, sobe ao bucket público ad-ingest e registra em generated_images. Use para cada ângulo antes de criar os anúncios.
allowed-tools: Bash, Read
---

# image-generate

Gera **uma** imagem de criativo e a deixa pronta para a Meta consumir por URL pública.

## Entrada

- `client` (slug, ex.: `cliente-exemplo`)
- `angle` (`autoridade` | `dor` | `oferta`)
- `aspect` (`square` | `portrait` | `landscape`; padrão `square`)
- `prompt` (texto do `image-prompt-generator`; **sem texto/letras na imagem**)

## Passo

Execute (escape o prompt com aspas):

```bash
node --env-file=.env.local scripts/generate-image.mjs \
  --client cliente-exemplo --angle autoridade --aspect square \
  --prompt "PROMPT AQUI"
```

A saída é um JSON em stdout:

```json
{ "generated_image_id": "...", "public_url": "https://.../ad-ingest/...", "storage_bucket": "ad-ingest", "storage_path": "...", "width": 1024, "height": 1024 }
```

## Contrato

- A imagem vai para o bucket **público `ad-ingest`** porque a Meta busca o criativo por URL pública
  (ADR-0003). Reaproveite `public_url` em `link_data.picture` ao criar o criativo.
- Idempotente por caminho (upsert). Não chama o MCP do Supabase — persiste via REST no script.
- Requer `OPENAI_API_KEY` e `SUPABASE_*` no ambiente. Sem `AskUserQuestion`.
