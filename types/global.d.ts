// Ambient declarations compartilhadas do monorepo.
//
// Onda 0: este arquivo existe para dar ao `tsc` ao menos uma entrada enquanto
// ainda não há código de feature. À medida que as ondas avançarem, mantenha
// aqui apenas tipos verdadeiramente globais; tipos de domínio vivem nos pacotes.
//
// A validação de env em runtime é feita por schema (Zod) em `web/lib/env.ts`
// (Onda 6) — este bloco apenas documenta as chaves para autocomplete.

declare global {
  namespace NodeJS {
    interface ProcessEnv {
      // Anthropic / OpenAI
      readonly CLAUDE_API_KEY?: string;
      readonly OPENAI_API_KEY?: string;
      // Supabase
      readonly SUPABASE_URL?: string;
      readonly SUPABASE_SECRET_KEY?: string;
      readonly NEXT_PUBLIC_SUPABASE_URL?: string;
      readonly NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?: string;
      readonly DATABASE_URL?: string;
      // Dashboard auth
      readonly DASHBOARD_PASSWORD?: string;
      readonly AUTH_SECRET?: string;
      // Nexus
      readonly NEXUS_MODEL?: string;
      readonly NEXUS_REVIEW_MODEL?: string;
    }
  }
}

export {};
