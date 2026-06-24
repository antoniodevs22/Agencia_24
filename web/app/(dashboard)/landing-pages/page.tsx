import Link from 'next/link';
import { listLandingPages } from '@/lib/services/landing';
import { Badge, Card, EmptyState, ErrorState, PageTitle } from '@/components/ui';
import { formatCents, formatDate } from '@/lib/format';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const STATUS_TONE = {
  deployed: 'green',
  building: 'blue',
  draft: 'gray',
  failed: 'red',
} as const;

export default async function LandingPagesPage() {
  let pages;
  try {
    pages = await listLandingPages();
  } catch (err) {
    return (
      <>
        <PageTitle>Landing pages</PageTitle>
        <ErrorState>{(err as Error).message}</ErrorState>
      </>
    );
  }

  return (
    <>
      <PageTitle subtitle="Páginas geradas e publicadas pela agência (Ondas 8/9)">
        Landing pages
      </PageTitle>
      {pages.length === 0 ? (
        <Card>
          <EmptyState>Nenhuma landing page ainda.</EmptyState>
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          {pages.map((p) => (
            <Card key={p.id}>
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{p.subdomain ?? '(sem subdomínio)'}</span>
                    <Badge tone={STATUS_TONE[p.status] ?? 'gray'}>{p.status}</Badge>
                    {p.noindex && <Badge tone="yellow">noindex</Badge>}
                  </div>
                  <p className="mt-1 text-xs text-neutral-500">
                    rascunho: {p.draft_status} · {formatCents(p.price_cents)} ·{' '}
                    {formatDate(p.created_at)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <Link href={`/landing-pages/${p.id}`} className="text-sm text-blue-300 hover:underline">
                    editar
                  </Link>
                  {p.url && (
                    <a
                      href={p.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sm text-blue-300 hover:underline"
                    >
                      abrir →
                    </a>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
