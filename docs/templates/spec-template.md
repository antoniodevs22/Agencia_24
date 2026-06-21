# SPEC-NNN — <nome da feature>

- **Status:** Rascunho | Em revisão | Aprovado | Implementado
- **Onda:** <número (SPEC §8)>
- **ADRs relacionados:** <ADR-XXXX, ...>

## Objetivo

O que esta feature entrega e por quê (vertical slice testável).

## Escopo

Dentro do escopo / fora do escopo (explícito).

## Contratos

Modelo de dados, schemas de entrada/saída (Zod), endpoints/skills, eventos. API-first:
o contrato vem antes do handler.

## Comportamento

Fluxos principais e de erro. Idempotência, concorrência, fail-safes.

## Segurança

Auth/authz, validação, segredos, superfícies públicas, PII. (Threat model em
`docs/security/threats/` se houver superfície nova.)

## Critérios de aceite

Lista verificável — como saber que está pronto (testes/comandos).
