'use client';

import { useState } from 'react';
import { SECTIONS, isSectionType } from '@template/lp-render';
import type { LandingPageSection } from '@/lib/services/types';

// Editor de rascunho da landing page (Onda 9, SPEC-012). Cada campo de texto/lista vira um input;
// onBlur grava via POST /api/landing/edit (PATCH em landing_page_sections). Lista = uma linha por item.

type FieldValue = string | number | boolean | string[];

function fieldsOf(section: LandingPageSection): Record<string, FieldValue> {
  return (section.fields ?? {}) as Record<string, FieldValue>;
}

async function postEdit(body: {
  landing_page_id: string;
  type: string;
  field: string;
  value: FieldValue;
}): Promise<{ ok: boolean; error?: string; section?: LandingPageSection }> {
  const res = await fetch('/api/landing/edit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    section?: LandingPageSection;
  };
  return { ok: res.ok, error: data.error, section: data.section };
}

function SectionCard({
  landingPageId,
  section,
  onSaved,
}: {
  landingPageId: string;
  section: LandingPageSection;
  onSaved: (s: LandingPageSection) => void;
}) {
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const schema = isSectionType(section.type) ? SECTIONS[section.type] : null;
  const fields = fieldsOf(section);

  async function save(field: string, value: FieldValue) {
    setStatus('saving');
    setError(null);
    const r = await postEdit({ landing_page_id: landingPageId, type: section.type, field, value });
    if (r.ok && r.section) {
      onSaved(r.section);
      setStatus('saved');
    } else {
      setStatus('error');
      setError(r.error ?? 'erro');
    }
  }

  return (
    <section className="rounded-lg border border-neutral-800 bg-neutral-900/40 p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-medium text-neutral-300">{section.type}</h2>
        <span className="text-xs text-neutral-500">
          {status === 'saving' && 'salvando…'}
          {status === 'saved' && 'salvo ✓'}
          {status === 'error' && <span className="text-red-400">erro: {error}</span>}
        </span>
      </div>

      {!schema ? (
        <p className="text-xs text-neutral-500">tipo de seção desconhecido (somente leitura)</p>
      ) : (
        <div className="flex flex-col gap-3">
          {schema.text.map((f) => (
            <label key={f} className="flex flex-col gap-1">
              <span className="text-xs text-neutral-500">{f}</span>
              <input
                type="text"
                defaultValue={typeof fields[f] === 'string' ? (fields[f] as string) : ''}
                onBlur={(e) => void save(f, e.target.value)}
                className="rounded border border-neutral-700 bg-neutral-950 px-2 py-1 text-sm text-neutral-100"
              />
            </label>
          ))}
          {schema.list.map((f) => (
            <label key={f} className="flex flex-col gap-1">
              <span className="text-xs text-neutral-500">{f} (uma linha por item)</span>
              <textarea
                rows={3}
                defaultValue={Array.isArray(fields[f]) ? (fields[f] as string[]).join('\n') : ''}
                onBlur={(e) =>
                  void save(
                    f,
                    e.target.value
                      .split('\n')
                      .map((x) => x.trim())
                      .filter(Boolean),
                  )
                }
                className="rounded border border-neutral-700 bg-neutral-950 px-2 py-1 text-sm text-neutral-100"
              />
            </label>
          ))}
        </div>
      )}
    </section>
  );
}

export function LandingEditor({
  landingPageId,
  sections: initial,
}: {
  landingPageId: string;
  sections: LandingPageSection[];
}) {
  const [sections, setSections] = useState(initial);
  const [publishMsg, setPublishMsg] = useState<string | null>(null);

  function onSaved(updated: LandingPageSection) {
    setSections((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
  }

  async function publish() {
    setPublishMsg('enfileirando…');
    const res = await fetch('/api/landing/publish', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ landing_page_id: landingPageId }),
    });
    const data = (await res.json().catch(() => ({}))) as { job_id?: string; error?: string };
    setPublishMsg(res.ok ? `publish enfileirado (${data.job_id})` : `erro: ${data.error}`);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => void publish()}
          className="rounded bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-500"
        >
          Publicar
        </button>
        {publishMsg && <span className="text-xs text-neutral-400">{publishMsg}</span>}
      </div>
      {sections.length === 0 ? (
        <p className="text-sm text-neutral-500">Esta página ainda não tem seções.</p>
      ) : (
        sections.map((s) => (
          <SectionCard key={s.id} landingPageId={landingPageId} section={s} onSaved={onSaved} />
        ))
      )}
    </div>
  );
}
