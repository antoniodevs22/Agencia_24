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
