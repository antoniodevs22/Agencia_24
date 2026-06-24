'use client';

// Error boundary RAIZ (Onda 11, ADR-0022). Substitui o root layout quando o próprio layout falha —
// precisa renderizar <html>/<body>. Sem stack/PII ao usuário.
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="pt-BR">
      <body className="bg-neutral-950 text-neutral-100">
        <div className="mx-auto max-w-md py-20 text-center">
          <h1 className="text-lg font-semibold">Erro inesperado</h1>
          <p className="mt-2 text-sm text-neutral-400">A aplicação encontrou um erro. Recarregue a página.</p>
          <button
            type="button"
            onClick={() => reset()}
            className="mt-5 rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500"
          >
            Recarregar
          </button>
        </div>
      </body>
    </html>
  );
}
