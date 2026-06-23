import Link from 'next/link';
import { listRecentAnalyses } from '@/lib/services/analyses';
import { Badge, Card, EmptyState, ErrorState, PageTitle } from '@/components/ui';
import { formatDate } from '@/lib/format';
import { verdictTone } from '@/lib/tone';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function AnalysesPage() {
  let analyses;
  try {
    analyses = await listRecentAnalyses(50);
  } catch (err) {
    return (
      <>
        <PageTitle>Análises</PageTitle>
        <ErrorState>{(err as Error).message}</ErrorState>
      </>
    );
  }

  return (
    <>
      <PageTitle subtitle="Diagnósticos de performance gravados pelas skills de análise">
        Análises
      </PageTitle>
      {analyses.length === 0 ? (
        <Card>
          <EmptyState>Nenhuma análise registrada ainda (skills da Onda 4).</EmptyState>
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          {analyses.map((a) => (
            <Card key={a.id}>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <Badge tone={verdictTone(a.overall_verdict)}>{a.overall_verdict}</Badge>
                    <span className="text-xs text-neutral-500">{a.objective ?? '—'}</span>
                  </div>
                  <p className="mt-2 text-sm text-neutral-300">{a.summary ?? 'Sem resumo.'}</p>
                </div>
                <div className="shrink-0 text-right text-xs text-neutral-500">
                  <div>{formatDate(a.created_at)}</div>
                  <Link className="hover:underline" href={`/funnel?analysis=${a.id}`}>
                    ver funil →
                  </Link>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
