// Primitivos visuais enxutos (sem estado; server-safe). shadcn/ui pode substituir depois.

export function Card({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-neutral-800 bg-neutral-900/40 p-5">
      {title && <h2 className="mb-3 text-sm font-medium text-neutral-400">{title}</h2>}
      {children}
    </section>
  );
}

export function PageTitle({ children, subtitle }: { children: React.ReactNode; subtitle?: string }) {
  return (
    <div className="mb-6">
      <h1 className="text-xl font-semibold tracking-tight">{children}</h1>
      {subtitle && <p className="mt-1 text-sm text-neutral-400">{subtitle}</p>}
    </div>
  );
}

const TONE: Record<string, string> = {
  green: 'bg-green-500/15 text-green-300 border-green-500/30',
  yellow: 'bg-yellow-500/15 text-yellow-300 border-yellow-500/30',
  red: 'bg-red-500/15 text-red-300 border-red-500/30',
  blue: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
  gray: 'bg-neutral-500/15 text-neutral-300 border-neutral-500/30',
};

export function Badge({ tone = 'gray', children }: { tone?: keyof typeof TONE; children: React.ReactNode }) {
  return (
    <span className={`inline-block rounded border px-2 py-0.5 text-xs ${TONE[tone] ?? TONE.gray}`}>
      {children}
    </span>
  );
}

export function EmptyState({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-neutral-500">{children}</p>;
}

export function ErrorState({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
      {children}
    </div>
  );
}
