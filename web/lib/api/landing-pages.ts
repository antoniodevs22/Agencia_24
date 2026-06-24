import 'server-only';
import { z } from 'zod';
import { applyEdit, isSectionType, InvalidEditError } from '@template/lp-render';
import type { FieldValue } from '@template/lp-render';
import {
  getLandingPageById,
  listSections,
  updateSectionFields,
  markDraftStatus,
} from '../services/landing';
import { enqueueJob } from '../services/jobs';
import type { LandingPageSection } from '../services/types';

// Camada de APLICAÇÃO do editor de LP (SPEC-012). Sem React/HTTP: valida a fronteira (Zod + schema
// da seção), aplica o edit-path via @template/lp-render e persiste pelo service (service_role).
// Ordem da Regra de Segurança: a autenticação é do middleware; aqui é validação → lógica.

// `value` pode ser string, number, boolean ou string[] (formas de campo das 17 seções).
const fieldValueSchema: z.ZodType<FieldValue> = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.array(z.string()),
]);

export const editSchema = z.object({
  landing_page_id: z.string().uuid(),
  type: z.string().min(1).max(40),
  field: z.string().min(1).max(60),
  value: fieldValueSchema,
});

export type EditInput = z.infer<typeof editSchema>;

export type EditResult =
  | { ok: true; section: LandingPageSection }
  | { ok: false; status: number; error: string };

/**
 * Aplica uma edição de rascunho a UMA seção. Valida o tipo de seção e o campo/forma contra o catálogo
 * (na dúvida, recusa), faz PATCH em landing_page_sections e marca a página como 'editing'.
 */
export async function applySectionEdit(input: EditInput): Promise<EditResult> {
  if (!isSectionType(input.type)) {
    return { ok: false, status: 400, error: `tipo de seção desconhecido: ${input.type}` };
  }

  const page = await getLandingPageById(input.landing_page_id);
  if (!page) return { ok: false, status: 404, error: 'landing_page_not_found' };

  const sections = await listSections(input.landing_page_id);
  const current = sections.find((s) => s.type === input.type);
  if (!current) {
    return { ok: false, status: 404, error: `seção ${input.type} não existe nesta página` };
  }

  let nextFields: Record<string, FieldValue>;
  try {
    nextFields = applyEdit(
      (current.fields ?? {}) as Record<string, FieldValue>,
      input.type,
      input.field,
      input.value,
    );
  } catch (err) {
    if (err instanceof InvalidEditError) return { ok: false, status: 400, error: err.message };
    throw err;
  }

  const updated = await updateSectionFields(
    input.landing_page_id,
    input.type,
    nextFields,
    current.version,
  );
  if (!updated) return { ok: false, status: 409, error: 'update_no_row' };

  // Editar volta o rascunho para 'editing' (best-effort; não falha a edição se isto der erro).
  try {
    await markDraftStatus(input.landing_page_id, 'editing');
  } catch {
    /* noop: o estado de rascunho é secundário ao conteúdo já gravado */
  }

  return { ok: true, section: updated };
}

export const publishSchema = z.object({ landing_page_id: z.string().uuid() });

export type PublishResult =
  | { ok: true; jobId: string }
  | { ok: false; status: number; error: string };

/**
 * Enfileira a publicação (job pesado). Idempotente: o índice único parcial (landing_page_id, kind)
 * barra um segundo landing_publish ativo. O dashboard NUNCA publica no request (SPEC §10).
 */
export async function enqueuePublish(landingPageId: string): Promise<PublishResult> {
  const page = await getLandingPageById(landingPageId);
  if (!page) return { ok: false, status: 404, error: 'landing_page_not_found' };

  try {
    const job = await enqueueJob({
      clientId: page.client_id,
      landingPageId,
      skill: 'publish-landing-page-cliente-exemplo',
      kind: 'landing_publish',
      args: page.subdomain ? { subdomain: page.subdomain } : {},
      requestedBy: 'dashboard',
    });
    return { ok: true, jobId: job.id };
  } catch (err) {
    return { ok: false, status: 409, error: String(err).slice(0, 160) };
  }
}
