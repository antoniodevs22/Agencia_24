// Guarda de orçamento — revalida SEMPRE no servidor (Regra de Segurança: nunca confie em valores
// do cliente para limites). Dinheiro em inteiro de centavos. Na dúvida, aborta (SPEC §11).

/**
 * Garante que a soma dos orçamentos diários das entidades cabe no teto do cliente.
 * @param {number} dailyBudgetCapCents teto do cliente (clients.daily_budget_cap_cents)
 * @param {number[]} requestedDailyCents orçamentos diários pedidos (por campanha/ad_set)
 */
export function assertWithinBudgetCap(dailyBudgetCapCents, requestedDailyCents) {
  if (!Number.isInteger(dailyBudgetCapCents) || dailyBudgetCapCents < 0) {
    throw new Error(`Teto de orçamento inválido: ${dailyBudgetCapCents}`);
  }
  for (const cents of requestedDailyCents) {
    if (!Number.isInteger(cents) || cents <= 0) {
      throw new Error(`Orçamento diário inválido (centavos inteiros > 0 esperados): ${cents}`);
    }
  }
  const total = requestedDailyCents.reduce((a, b) => a + b, 0);
  if (total > dailyBudgetCapCents) {
    throw new Error(
      `Orçamento diário total (${total}c) excede o teto do cliente (${dailyBudgetCapCents}c) — abortando.`,
    );
  }
  return total;
}
