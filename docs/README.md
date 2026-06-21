# Documentação — estrutura Diátaxis

A documentação segue [Diátaxis](https://diataxis.fr/), separada por necessidade do leitor:

| Pasta | Tipo | Responde |
|---|---|---|
| `tutorials/` | Tutoriais | "me ensine do zero" — passos guiados para aprender |
| `how-to/` | How-to guides | "como faço X" — receitas para uma tarefa específica |
| `reference/` | Referência | "qual é o contrato" — descrições técnicas precisas |
| `explanation/` | Explicação | "por quê" — contexto, conceitos, trade-offs |

Além dos quatro quadrantes:

- `adr/` — **Architecture Decision Records** (formato Nygard): uma decisão estrutural por arquivo.
- `specs/` — **Especificações de feature**: escritas **antes** do código (Docs as Code, SPEC §11).
- `security/threats/` — **Threat models STRIDE**, um por superfície nova.
- `templates/` — modelos para ADR e spec (copie ao criar um novo).

## Convenção

Antes de cada onda (SPEC §8): escreva/atualize a spec da feature em `specs/` e registre um ADR em
`adr/` quando houver decisão estrutural. Numere ADRs sequencialmente (`NNNN-titulo-kebab.md`).
O mapa de ADRs/specs por onda está no `SPEC-000-build-from-scratch.md` §13.
