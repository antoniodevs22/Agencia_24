import 'server-only';
import { getNexusEnv } from '../env';

// TTS via ElevenLabs (raw fetch). Opcional: sem ELEVENLABS_API_KEY/VOICE_ID, lança NotConfigured e
// a rota responde 501 (a UI mostra só o texto). Best-effort, igual ao padrão fail-open do projeto.

export class TtsNotConfiguredError extends Error {
  constructor() {
    super('TTS não configurado (ELEVENLABS_API_KEY/VOICE_ID ausente)');
    this.name = 'TtsNotConfiguredError';
  }
}

/** Sintetiza fala (MPEG) a partir de texto. Retorna os bytes do áudio. */
export async function synthesize(text: string): Promise<ArrayBuffer> {
  const env = getNexusEnv();
  if (!env.ELEVENLABS_API_KEY || !env.ELEVENLABS_VOICE_ID) throw new TtsNotConfiguredError();

  const res = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${env.ELEVENLABS_VOICE_ID}`,
    {
      method: 'POST',
      headers: {
        'xi-api-key': env.ELEVENLABS_API_KEY,
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      body: JSON.stringify({
        text: text.slice(0, 2000),
        model_id: 'eleven_multilingual_v2',
      }),
    },
  );
  if (!res.ok) {
    throw new Error(`ElevenLabs TTS ${res.status}: ${(await res.text()).slice(0, 200)}`);
  }
  return res.arrayBuffer();
}
