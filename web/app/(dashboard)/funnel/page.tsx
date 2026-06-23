import { listRecentAnalyses } from '@/lib/services/analyses';
import { listFunnelByAnalysis } from '@/lib/services/funnel';
import { Badge, Card, EmptyState, ErrorState, PageTitle } from '@/components/ui';
import { formatCents, formatDate, formatPct } from '@/lib/format';
import { verdictTone } from '@/lib/tone';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function FunnelPage({
  searchParams,
}: {
  searchParams: Promise<{ analysis?: string }>;
}) {
  const { analysis: analysisParam } = await searchParams;

  let analysisId = analysisParam;
  let verdict: string | undefined;
  let createdAt: string | undefined;
  let events;

  try {
    if (!analysisId) {
      const recent = await listRecentAnalyses(1);
      const latest = recent[0];
      analysisId = latest?.id;
      verdict = latest?.overall_verdict;
      createdAt = latest?.created_at;
    }
    events = analysisId ? await listFunnelByAnalysis(analysisId) : [];
  } catch (err) {
    return (
      <>
        <PageTitle>Funil de conversão</PageTitle>
        <ErrorState>{(err as Error).message}</ErrorState>
      </>
    );
  }

  return (
    <>
      <PageTitle subtitle="Etapas do funil (impression → purchase) com CVR por etapa">
        Funil de conversão
      </PageTitle>

      {!analysisId ? (
        <Card>
          <EmptyState>Sem análises ainda — o funil aparece após a Onda 4 rodar.</EmptyState>
        </Card>
      ) : (
        <Card
          title={`Análise ${analysisId.slice(0, 8)}${createdAt ? ` · ${formatDate(createdAt)}` : ''}`}
        >
          {verdict && (
            <div className="mb-3">
              <Badge tone={verdictTone(verdict as never)}>{verdict}</Badge>
            </div>
          )}
          {events.length === 0 ? (
            <EmptyState>Nenhum evento de funil para esta análise.</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase text-neutral-500">
                  <tr>
                    <th className="py-2 pr-4">Etapa</th>
                    <th className="py-2 pr-4">Nível</th>
                    <th className="py-2 pr-4">Contagem</th>
                    <th className="py-2 pr-4">Valor</th>
                    <th className="py-2 pr-4">Custo/evento</th>
                    <th className="py-2 pr-4">CVR ant.</th>
                    <th className="py-2 pr-4">CVR topo</th>
                  </tr>
                </thead>
                <tbody>
                  {events.map((e) => (
                    <tr key={e.id} className="border-t border-neutral-800">
                      <td className="py-2 pr-4 text-neutral-200">
                        {e.step_order}. {e.event_type}
                      </td>
                      <td className="py-2 pr-4 text-neutral-400">{e.level}</td>
                      <td className="py-2 pr-4">{e.count ?? '—'}</td>
                      <td className="py-2 pr-4">{formatCents(e.value_cents)}</td>
                      <td className="py-2 pr-4">{formatCents(e.cost_per_event_cents)}</td>
                      <td className="py-2 pr-4">{formatPct(e.cvr_from_prev)}</td>
                      <td className="py-2 pr-4">{formatPct(e.cvr_from_top)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </>
  );
}
