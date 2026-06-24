import 'server-only';
import type { FieldValue } from '@template/lp-render';
import { select, update } from '../supabase';
import type { LandingPage, LandingPageSection } from './types';

const COLUMNS =
  'id,client_id,subdomain,url,price_cents,noindex,status,draft_status,created_at';

const SECTION_COLUMNS = 'id,landing_page_id,type,position,enabled,fields,version,updated_at';

/** Landing pages mais recentes (todas as contas). */
export async function listLandingPages(limit = 50): Promise<LandingPage[]> {
  return select<LandingPage>('landing_pages', {}, { columns: COLUMNS, order: 'created_at.desc', limit });
}

/** Uma landing page por id (ou null). */
export async function getLandingPageById(id: string): Promise<LandingPage | null> {
  const rows = await select<LandingPage>(
    'landing_pages',
    { id: `eq.${id}` },
    { columns: COLUMNS, limit: 1 },
  );
  return rows[0] ?? null;
}

/** Seções de uma landing page, em ordem de posição. */
export async function listSections(landingPageId: string): Promise<LandingPageSection[]> {
  return select<LandingPageSection>(
    'landing_page_sections',
    { landing_page_id: `eq.${landingPageId}` },
    { columns: SECTION_COLUMNS, order: 'position.asc' },
  );
}

/**
 * Aplica os novos `fields` de UMA seção (PATCH por (landing_page_id, type)). O trigger move
 * `updated_at`; bump explícito de `version` para refletir a edição. Devolve a seção atualizada.
 */
export async function updateSectionFields(
  landingPageId: string,
  type: string,
  fields: Record<string, FieldValue>,
  version: number,
): Promise<LandingPageSection | null> {
  const rows = await update<LandingPageSection>(
    'landing_page_sections',
    { landing_page_id: `eq.${landingPageId}`, type: `eq.${type}` },
    { fields, version: version + 1 },
  );
  return rows[0] ?? null;
}

/** Marca o estado de rascunho da página (ex.: 'editing' após uma edição). */
export async function markDraftStatus(landingPageId: string, draftStatus: string): Promise<void> {
  await update('landing_pages', { id: `eq.${landingPageId}` }, { draft_status: draftStatus });
}
