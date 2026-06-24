'use client';
import { useEffect, useState } from 'react';
import { useVoice } from './useVoice';
import { useNarrations } from './useNarrations';
import { Visualizer } from './Visualizer';

// Widget flutuante do Nexus (Onda 7 + modo autônomo Onda 9). Voz (push-to-talk com auto-stop) +
// texto como fallback + confirmação em dois turnos. No modo autônomo, o widget faz polling das
// narrações da sessão e as fala. Tudo client-side; o backend faz a orquestração segura.

export function NexusWidget() {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [sessionId, setSessionId] = useState('');
  const v = useVoice();

  // session_id estável por sessão de browser (gerado no cliente — evita mismatch de hidratação).
  useEffect(() => {
    setSessionId(crypto.randomUUID());
  }, []);

  const { narrations } = useNarrations(sessionId, open && sessionId !== '');

  const send = () => {
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    void v.sendMessage(text);
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-5 right-5 z-50 rounded-full bg-indigo-600 px-4 py-3 text-sm font-medium text-white shadow-lg hover:bg-indigo-500"
      >
        Nexus
      </button>
    );
  }

  const listening = v.status === 'listening';

  return (
    <div className="fixed bottom-5 right-5 z-50 flex w-80 flex-col rounded-xl border border-zinc-200 bg-white shadow-xl">
      <div className="flex items-center justify-between border-b border-zinc-100 px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold">Nexus</span>
          <Visualizer status={v.status} />
        </div>
        <button type="button" onClick={() => setOpen(false)} className="text-zinc-400 hover:text-zinc-600" aria-label="Fechar">
          ✕
        </button>
      </div>

      <div className="flex max-h-72 flex-col gap-2 overflow-y-auto px-3 py-2 text-sm">
        {v.turns.length === 0 && (
          <p className="text-zinc-400">Pergunte algo ou peça uma ação. Ex.: “analisar cliente-exemplo”.</p>
        )}
        {v.turns.map((t, i) => (
          <div key={i} className={t.role === 'user' ? 'text-right' : 'text-left'}>
            <span
              className={`inline-block rounded-lg px-2.5 py-1.5 ${
                t.role === 'user' ? 'bg-indigo-50 text-indigo-900' : 'bg-zinc-100 text-zinc-800'
              }`}
            >
              {t.text}
            </span>
          </div>
        ))}
        {v.error && <p className="text-xs text-red-600">{v.error}</p>}

        {narrations.length > 0 && (
          <div className="mt-1 flex flex-col gap-1 border-t border-zinc-100 pt-2">
            <span className="text-[10px] uppercase tracking-wide text-zinc-400">Modo autônomo</span>
            {narrations.map((n) => (
              <p key={n.id} className="text-xs text-zinc-600">
                {n.kind === 'opinion' ? '💬 ' : '• '}
                {n.text}
              </p>
            ))}
          </div>
        )}
      </div>

      {v.pending && (
        <div className="border-t border-amber-100 bg-amber-50 px-3 py-2 text-sm">
          <p className="mb-2 text-amber-900">Confirmar: {v.pending.label}?</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => void v.confirm()} className="rounded bg-emerald-600 px-3 py-1 text-xs font-medium text-white hover:bg-emerald-500">
              Confirmar
            </button>
            <button type="button" onClick={v.cancel} className="rounded bg-zinc-200 px-3 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-300">
              Cancelar
            </button>
          </div>
        </div>
      )}

      <div className="flex items-center gap-2 border-t border-zinc-100 px-3 py-2">
        <button
          type="button"
          onClick={() => (listening ? v.stopListening() : void v.startListening())}
          className={`rounded-full px-3 py-2 text-xs font-medium text-white ${
            listening ? 'bg-red-600 hover:bg-red-500' : 'bg-indigo-600 hover:bg-indigo-500'
          }`}
        >
          {listening ? 'Parar' : '🎤'}
        </button>
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && send()}
          placeholder="Digite uma mensagem…"
          className="min-w-0 flex-1 rounded border border-zinc-200 px-2 py-1.5 text-sm focus:border-indigo-400 focus:outline-none"
        />
        <button type="button" onClick={send} className="rounded bg-zinc-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-700">
          Enviar
        </button>
      </div>
    </div>
  );
}
