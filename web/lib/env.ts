import 'server-only';
import { z } from 'zod';

// Contrato de env do servidor (SPEC §7 / .env.example). Validado LAZY: a primeira leitura em
// runtime valida e cacheia. Não validamos no import para que `next build` passe SEM segredos
// (ADR-0005) — as páginas de dados são force-dynamic e só leem env ao atender uma request.

const serverEnvSchema = z.object({
  SUPABASE_URL: z.string().url(),
  SUPABASE_SECRET_KEY: z.string().min(1),
  // Auth (ADR-0006): DASHBOARD_PASSWORD guarda o HASH SHA-256 (hex), não a senha.
  DASHBOARD_PASSWORD: z.string().min(1),
  AUTH_SECRET: z.string().min(32, 'AUTH_SECRET deve ter >=32 bytes'),
  // Rate limit (opcional: se ausente, o login degrada para fail-open com log).
  UPSTASH_REDIS_REST_URL: z.string().url().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1).optional(),
  // Turnstile (opcional): se a secret existir, o login valida o token.
  CLOUDFLARE_TURNSTILE_SECRET_KEY: z.string().min(1).optional(),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cached: ServerEnv | null = null;

/** Valida e retorna a env do servidor (lazy + cacheado). Lança claro se algo obrigatório faltar. */
export function getEnv(): ServerEnv {
  if (cached) return cached;
  const parsed = serverEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const missing = parsed.error.issues.map((i) => i.path.join('.')).join(', ');
    throw new Error(`Configuração de ambiente inválida/ausente: ${missing}`);
  }
  cached = parsed.data;
  return cached;
}

// ── Nexus (Onda 7) ───────────────────────────────────────────────────────────
// Schema próprio + lazy: o dashboard não depende das chaves do Nexus. STT/TTS são opcionais
// (degradam sem chave, como o rate limit). NEXUS_MODEL default = claude-opus-4-8 (mais capaz).
const nexusEnvSchema = z.object({
  CLAUDE_API_KEY: z.string().min(1),
  // Default claude-sonnet-4-6 (decisão do SPEC §10: latência para voz). Operador pode trocar via env.
  NEXUS_MODEL: z.string().min(1).default('claude-sonnet-4-6'),
  // Modelo da live review (Onda 9/11) — opinião com visão é ponto de extensão. Opcional, com default.
  NEXUS_REVIEW_MODEL: z.string().min(1).default('claude-sonnet-4-6'),
  // STT (OpenAI Whisper) — opcional; sem a chave, /nexus/stt responde 501.
  OPENAI_API_KEY: z.string().min(1).optional(),
  // TTS (ElevenLabs) — opcional; sem a chave, /nexus/tts responde 501 (UI cai p/ texto).
  ELEVENLABS_API_KEY: z.string().min(1).optional(),
  ELEVENLABS_VOICE_ID: z.string().min(1).optional(),
});

export type NexusEnv = z.infer<typeof nexusEnvSchema>;

let nexusCached: NexusEnv | null = null;

/** Env do Nexus (lazy + cacheado). Lança claro se o CLAUDE_API_KEY obrigatório faltar. */
export function getNexusEnv(): NexusEnv {
  if (nexusCached) return nexusCached;
  const parsed = nexusEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const missing = parsed.error.issues.map((i) => i.path.join('.')).join(', ');
    throw new Error(`Configuração do Nexus inválida/ausente: ${missing}`);
  }
  nexusCached = parsed.data;
  return nexusCached;
}
