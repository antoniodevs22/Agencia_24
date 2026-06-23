import { notFound } from 'next/navigation';
import { getClientBySlug } from '@/lib/services/clients';
import { listCampaignsByClient } from '@/lib/services/campaigns';
import { listAnalysesByClient } from '@/lib/services/analyses';
import { Badge, Card, EmptyState, ErrorState, PageTitle } from '@/components/ui';
import { formatCents, formatDate } from '@/lib/format';
import { verdictTone } from '@/lib/tone';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function ClientPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  let client;
  let campaigns;
  let analyses;
  try {
    client = await getClientBySlug(slug);
    if (!client) notFound();
    [campaigns, analyses] = await Promise.all([
      listCampaignsByClient(client.id),
      listAnalysesByClient(client.id, 10),
    ]);
  } catch (err) {
    if ((err as { digest?: string }).digest === 'NEXT_NOT_FOUND') throw err;
    return (
      <>
        <PageTitle>{slug}</PageTitle>
        <ErrorState>{(err as Error).message}</ErrorState>
      </>
    );
  }

  return (
    <>
      <PageTitle subtitle={`${client.ad_account_id ?? 'sem conta Meta'} · ${client.currency}`}>
        {client.name}
      </PageTitle>

      <div className="mb-6 flex flex-wrap gap-2 text-xs text-neutral-400">
        <span className="rounded border border-neutral-800 px-2 py-1">
          teto {formatCents(client.daily_budget_cap_cents, client.currency)}/dia
        </span>
        {client.default_landing_url && (
          <span className="rounded border border-neutral-800 px-2 py-1">
            LP padrão: {client.default_landing_url}
          </span>
        )}
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card title="Campanhas">
          {campaigns.length === 0 ? (
            <EmptyState>Nenhuma campanha.</EmptyState>
          ) : (
            <ul className="flex flex-col gap-2 text-sm">
              {campaigns.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2">
                  <span className="truncate text-neutral-200">{c.name}</span>
                  <span className="flex items-center gap-2">
                    <span className="text-xs text-neutral-500">{c.objective}</span>
                    <Badge tone={c.status === 'ACTIVE' ? 'green' : 'gray'}>{c.status}</Badge>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Análises do cliente">
          {analyses.length === 0 ? (
            <EmptyState>Nenhuma análise.</EmptyState>
          ) : (
            <ul className="flex flex-col gap-2 text-sm">
              {analyses.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-2">
                  <span className="text-xs text-neutral-500">{formatDate(a.created_at)}</span>
                  <Badge tone={verdictTone(a.overall_verdict)}>{a.overall_verdict}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
