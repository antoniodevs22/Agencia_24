// Opinião de revisão (Onda 9, SPEC-014 / ADR-0020). PURO por injeção → testável sem rede.
// Por padrão, resume os fatos do frame de forma determinística. A versão com LLM + visão é injetada
// atrás da mesma interface (ponto de extensão): quando houver CLAUDE_API_KEY + screenshot, o frame
// vira prompt (conteúdo = dado delimitado) e a resposta do modelo vira a opinião.

import type { ReviewFrame } from './review-frame';

/** Gera uma opinião assíncrona a partir do frame (ex.: chamada ao modelo com visão). */
export type VisionReviewer = (frame: ReviewFrame) => Promise<string>;

/** Resumo determinístico (sem rede). Curto (1–2 frases). */
export function deterministicOpinion(frame: ReviewFrame): string {
  const where = frame.url ? ` (${frame.url})` : '';
  return `Revisei o resultado de ${frame.kind}${where}. ${frame.factsText}.`;
}

/**
 * Opinião do review. Se um `reviewer` (LLM/visão) for injetado, usa-o; em erro, cai no resumo
 * determinístico (fail-safe — a review nunca trava o avanço da fase).
 */
export async function reviewOpinion(
  frame: ReviewFrame,
  reviewer?: VisionReviewer,
): Promise<string> {
  if (!reviewer) return deterministicOpinion(frame);
  try {
    const text = (await reviewer(frame)).trim();
    return text || deterministicOpinion(frame);
  } catch {
    return deterministicOpinion(frame);
  }
}
