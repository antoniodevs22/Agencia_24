# Regra — Testes

Vale em todas as ondas (SPEC §11).

## Pirâmide

- **Muito unit**: lógica de `domain/` e `application/` é testada de forma isolada, sem I/O.
- **Médio integração**: tudo que toca I/O real (DB, MCP, REST, storage) tem teste de integração.
- **Pouco e2e**: fluxos críticos selecionados (login, job claim→execute→complete, publish de LP).

## Princípios

- **Bug fix começa por um teste que reproduz** a falha; só então corrija até o teste passar.
- Teste **comportamento e contratos**, não detalhes de implementação.
- Testes determinísticos: sem rede real em unit; faça stub/fake nas fronteiras (interfaces do domínio).
- Nomeie `*.test.ts` / `*.spec.ts`; o Vitest coleta em qualquer pacote (ver `vitest.config.ts`).
- Dados sensíveis nunca em fixtures versionadas.

## Cobertura

- Mínimo obrigatório em `domain/` e `application/`. CI (Onda 11) bloqueia merge se cair abaixo.

## Comando

```bash
npm test            # vitest run (passWithNoTests enquanto não há testes)
npm run test:watch  # desenvolvimento
```
