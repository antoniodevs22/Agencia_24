'use client';

// Error boundary de segmento (Onda 11, ADR-0022). Não vaza stack/detalhe ao usuário; o digest liga
// ao log do servidor. Botão de retry (reset).
export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-md py-20 text-center">
      <h1 className="text-lg font-semibold text-neutral-100">Algo deu errado</h1>
      <p className="mt-2 text-sm text-neutral-400">
        Ocorreu um erro ao carregar esta página. Tente novamente.
      </p>
      <button
        type="button"
        onClick={() => reset()}
        className="mt-5 rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500"
      >
        Tentar de novo
      </button>
    </div>
  );
}
