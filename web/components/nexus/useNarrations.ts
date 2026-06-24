'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

// Polling das narrações do modo autônomo (Onda 9). O browser pergunta ao banco (via API) pelas
// narrações novas da sua sessão e as FALA (TTS; degrada para só exibir o texto). Cursor por
// created_at para nunca repetir/falar duas vezes a mesma narração.

export interface Narration {
  id: string;
  text: string;
  kind: 'status' | 'opinion' | 'system';
  image_path: string | null;
  created_at: string;
}

async function speak(text: string): Promise<void> {
  try {
    const res = await fetch('/api/nexus/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    if (!res.ok) return; // TTS off → silencioso (texto na tela)
    const buf = await res.arrayBuffer();
    const url = URL.createObjectURL(new Blob([buf], { type: 'audio/mpeg' }));
    const audio = new Audio(url);
    audio.onended = () => URL.revokeObjectURL(url);
    await audio.play();
  } catch {
    /* fala é best-effort */
  }
}

/**
 * Poll de narrações para `sessionId`. Enquanto `active`, busca a cada `intervalMs` e fala as novas.
 * Devolve a lista acumulada (para o feed do widget).
 */
export function useNarrations(sessionId: string, active: boolean, intervalMs = 4000) {
  const [narrations, setNarrations] = useState<Narration[]>([]);
  const cursorRef = useRef<string | undefined>(undefined);
  const seenRef = useRef<Set<string>>(new Set());

  const poll = useCallback(async () => {
    const params = new URLSearchParams({ session_id: sessionId });
    if (cursorRef.current) params.set('after', cursorRef.current);
    try {
      const res = await fetch(`/api/nexus/autonomous/narrations?${params.toString()}`);
      if (!res.ok) return;
      const data = (await res.json()) as { narrations: Narration[] };
      const fresh = data.narrations.filter((n) => !seenRef.current.has(n.id));
      if (fresh.length === 0) return;
      for (const n of fresh) seenRef.current.add(n.id);
      cursorRef.current = fresh[fresh.length - 1]?.created_at ?? cursorRef.current;
      setNarrations((prev) => [...prev, ...fresh]);
      for (const n of fresh) await speak(n.text);
    } catch {
      /* poll é best-effort; tenta de novo no próximo tick */
    }
  }, [sessionId]);

  useEffect(() => {
    if (!active || !sessionId) return;
    const id = setInterval(() => void poll(), intervalMs);
    void poll();
    return () => clearInterval(id);
  }, [active, sessionId, intervalMs, poll]);

  return { narrations };
}
