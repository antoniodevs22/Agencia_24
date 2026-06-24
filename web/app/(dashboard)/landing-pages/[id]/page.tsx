import Link from 'next/link';
import { getLandingPageById, listSections } from '@/lib/services/landing';
import { Badge, ErrorState, PageTitle } from '@/components/ui';
import { LandingEditor } from '@/components/landing/LandingEditor';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function LandingPageEditorPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  let page;
  let sections;
  try {
    page = await getLandingPageById(id);
    if (!page) {
      return (
        <>
          <PageTitle>Editor de landing</PageTitle>
          <ErrorState>Landing page não encontrada.</ErrorState>
        </>
      );
    }
    sections = await listSections(id);
  } catch (err) {
    return (
      <>
        <PageTitle>Editor de landing</PageTitle>
        <ErrorState>{(err as Error).message}</ErrorState>
      </>
    );
  }

  return (
    <>
      <PageTitle subtitle={`${page.subdomain ?? '(sem subdomínio)'} · rascunho: ${page.draft_status}`}>
        Editor de landing
      </PageTitle>
      <div className="mb-4 flex items-center gap-2">
        <Badge tone={page.noindex ? 'yellow' : 'green'}>{page.noindex ? 'noindex' : 'indexável'}</Badge>
        <Badge tone="gray">{page.status}</Badge>
        <Link href="/landing-pages" className="ml-auto text-sm text-blue-300 hover:underline">
          ← todas
        </Link>
      </div>
      <LandingEditor landingPageId={id} sections={sections} />
    </>
  );
}
