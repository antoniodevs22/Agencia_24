// Utilitários de formatação puros (sem I/O, sem segredo) — usáveis em server e client.

/** Centavos (inteiro) → string monetária. Dinheiro é sempre centavos no banco (SPEC §6). */
export function formatCents(cents: number | null | undefined, currency = 'BRL'): string {
  if (cents == null) return '—';
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency }).format(cents / 100);
}

/** ISO timestamp → data/hora curta pt-BR. */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('pt-BR');
}

/** Razão 0..1 → percentual. */
export function formatPct(ratio: number | null | undefined): string {
  if (ratio == null) return '—';
  return `${(ratio * 100).toFixed(2)}%`;
}
