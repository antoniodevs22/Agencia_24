import Link from 'next/link';

// 404 (Onda 11). Página consistente, sem vazar nada do servidor.
export default function NotFound() {
  return (
    <div className="mx-auto max-w-md py-20 text-center">
      <h1 className="text-lg font-semibold text-neutral-100">Página não encontrada</h1>
      <p className="mt-2 text-sm text-neutral-400">O recurso que você procura não existe.</p>
      <Link
        href="/"
        className="mt-5 inline-block rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500"
      >
        Voltar ao início
      </Link>
    </div>
  );
}
