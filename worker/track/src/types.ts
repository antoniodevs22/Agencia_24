// Shims mínimos dos bindings do Cloudflare Workers. Evitamos depender de @cloudflare/workers-types no
// typecheck raiz (que roda com types:["node"]); declaramos só o subconjunto que de fato usamos. As
// APIs Web-standard (Request/Response/Headers/URL/crypto/fetch) vêm dos tipos do Node 22.

export interface D1Result {
  success: boolean;
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  run(): Promise<D1Result>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

export interface KVNamespace {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

/** Contexto de execução do Worker — só o que usamos para trabalho best-effort pós-resposta. */
export interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

/** Bindings/segredos do Worker de tracking. Segredos vêm de `wrangler secret put`, nunca do toml. */
export interface Env {
  ALLOWED_ORIGIN_SUFFIX: string;
  RATE_LIMIT_MAX?: string;
  RATE_LIMIT_WINDOW_SEC?: string;
  // Espelho NO-PII no Supabase (RLS deny-by-default → escrita via service_role).
  SUPABASE_URL?: string;
  SUPABASE_SECRET_KEY?: string;
  // Bindings (opcionais em dev → degradam com segurança).
  TRACK_DB?: D1Database;
  RATE_KV?: KVNamespace;
}
