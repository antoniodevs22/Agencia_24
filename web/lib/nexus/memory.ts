// Sanitização do histórico de conversa do Nexus. O histórico vem do CLIENTE (entrada hostil), então
// é validado em fronteira antes de virar prompt: papéis válidos, texto plano, limites de tamanho.
// PURO e sem I/O → testável; importável fora de RSC.

export interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

const MAX_TURNS = 20; // mantém o prompt enxuto (cache + custo)
const MAX_TEXT = 4000; // limita superfície de abuso por turno

/**
 * Normaliza um histórico cru em turnos de texto seguros. Mantém só os últimos MAX_TURNS,
 * descarta entradas malformadas e trunca textos longos. Nunca lança.
 */
export function sanitizeHistory(raw: unknown): ChatTurn[] {
  if (!Array.isArray(raw)) return [];
  const out: ChatTurn[] = [];
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue;
    const rec = item as Record<string, unknown>;
    const role = rec['role'];
    const text = rec['text'] ?? rec['content'];
    if ((role !== 'user' && role !== 'assistant') || typeof text !== 'string') continue;
    const clean = text.trim().slice(0, MAX_TEXT);
    if (clean) out.push({ role, text: clean });
  }
  return out.slice(-MAX_TURNS);
}
