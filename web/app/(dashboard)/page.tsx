import Link from 'next/link';
import { listClients } from '@/lib/services/clients';
import { listRecentJobs } from '@/lib/services/jobs';
import { listRecentAnalyses } from '@/lib/services/analyses';
import { Badge, Card, EmptyState, ErrorState, PageTitle } from '@/components/ui';
import { formatCents, formatDate } from '@/lib/format';
import { jobStatusTone, verdictTone } from '@/lib/tone';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function OverviewPage() {
  let data;
  try {
    const [clients, jobs, analyses] = await Promise.all([
      listClients(),
      listRecentJobs(8),
      listRecentAnalyses(8),
    ]);
    data = { clients, jobs, analyses };
  } catch (err) {
    return (
      <>
        <PageTitle subtitle="Visão geral da operação">Overview</PageTitle>
        <ErrorState>Não foi possível ler o banco: {(err as Error).message}</ErrorState>
      </>
    );
  }

  return (
    <>
      <PageTitle subtitle="Visão geral da operação">Overview</PageTitle>
      <div className="grid gap-6 md:grid-cols-2">
        <Card title="Clientes">
          {data.clients.length === 0 ? (
            <EmptyState>Nenhum cliente cadastrado.</EmptyState>
          ) : (
            <ul className="flex flex-col gap-2">
              {data.clients.map((c) => (
                <li key={c.id} className="flex items-center justify-between">
                  <Link className="hover:underline" href={`/clients/${c.slug}`}>
                    {c.name}
                  </Link>
                  <span className="text-xs text-neutral-500">
                    teto {formatCents(c.daily_budget_cap_cents, c.currency)}/dia
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Fila — jobs recentes">
          {data.jobs.length === 0 ? (
            <EmptyState>Fila vazia.</EmptyState>
          ) : (
            <ul className="flex flex-col gap-2 text-sm">
              {data.jobs.map((j) => (
                <li key={j.id} className="flex items-center justify-between gap-2">
                  <span className="truncate text-neutral-300">{j.skill}</span>
                  <Badge tone={jobStatusTone(j.status)}>{j.status}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Análises recentes">
          {data.analyses.length === 0 ? (
            <EmptyState>Nenhuma análise ainda.</EmptyState>
          ) : (
            <ul className="flex flex-col gap-2 text-sm">
              {data.analyses.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-2">
                  <span className="truncate text-neutral-400">{formatDate(a.created_at)}</span>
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
