'use client';
import type { NexusStatus } from './useVoice';

// Indicador visual simples do estado do Nexus (sem canvas — CSS puro, respeita a CSP por nonce).
const LABEL: Record<NexusStatus, string> = {
  idle: 'Ocioso',
  listening: 'Ouvindo…',
  thinking: 'Pensando…',
  speaking: 'Falando…',
};

const COLOR: Record<NexusStatus, string> = {
  idle: 'bg-zinc-400',
  listening: 'bg-emerald-500',
  thinking: 'bg-amber-500',
  speaking: 'bg-indigo-500',
};

export function Visualizer({ status }: { status: NexusStatus }) {
  const animate = status !== 'idle';
  return (
    <div className="flex items-center gap-2 text-xs text-zinc-500">
      <span
        className={`inline-block h-2.5 w-2.5 rounded-full ${COLOR[status]} ${animate ? 'animate-pulse' : ''}`}
        aria-hidden
      />
      <span>{LABEL[status]}</span>
    </div>
  );
}
