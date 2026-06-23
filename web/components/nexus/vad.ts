// Voice Activity Detection — helpers PUROS (sem DOM/React), testáveis. O hook usa estes cálculos
// sobre os samples do AnalyserNode para auto-encerrar a gravação após um trecho de silêncio.

/** RMS (energia) de um frame de áudio em ponto flutuante [-1, 1]. */
export function rms(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i] ?? 0;
    sum += s * s;
  }
  return Math.sqrt(sum / samples.length);
}

/** True se o frame tem fala (energia acima do limiar). */
export function isSpeech(frameRms: number, threshold = 0.015): boolean {
  return frameRms >= threshold;
}

/**
 * Decide se deve auto-encerrar: houve fala antes e agora o silêncio passou de `silenceMs`.
 * Mantém o estado mínimo do lado de fora (quando começou o silêncio) — função pura.
 */
export function shouldStop(opts: {
  hadSpeech: boolean;
  silenceStartedAt: number | null;
  now: number;
  silenceMs?: number;
}): boolean {
  const { hadSpeech, silenceStartedAt, now, silenceMs = 1200 } = opts;
  if (!hadSpeech || silenceStartedAt === null) return false;
  return now - silenceStartedAt >= silenceMs;
}
