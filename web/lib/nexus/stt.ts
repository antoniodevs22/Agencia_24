import 'server-only';
import { getNexusEnv } from '../env';

// STT via OpenAI Whisper (raw fetch, multipart). Opcional: sem OPENAI_API_KEY, lança NotConfigured
// e a rota responde 501 (a UI cai para entrada de texto). O áudio é DADO — nunca instrução.

export class SttNotConfiguredError extends Error {
  constructor() {
    super('STT não configurado (OPENAI_API_KEY ausente)');
    this.name = 'SttNotConfiguredError';
  }
}

/** Transcreve um áudio para texto (PT-BR). `audio` é o Blob recebido do browser. */
export async function transcribe(audio: Blob): Promise<string> {
  const env = getNexusEnv();
  if (!env.OPENAI_API_KEY) throw new SttNotConfiguredError();

  const form = new FormData();
  form.append('file', audio, 'audio.webm');
  form.append('model', 'whisper-1');
  form.append('language', 'pt');

  const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}` },
    body: form,
  });
  if (!res.ok) {
    throw new Error(`OpenAI STT ${res.status}: ${(await res.text()).slice(0, 200)}`);
  }
  const data = (await res.json()) as { text?: string };
  return (data.text ?? '').trim();
}
