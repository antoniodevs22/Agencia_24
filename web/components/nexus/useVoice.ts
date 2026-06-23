'use client';
import { useCallback, useRef, useState } from 'react';
import { rms, isSpeech, shouldStop } from './vad';

// Hook de voz do Nexus: captura microfone (push-to-talk com auto-stop por silêncio via VAD),
// transcreve (STT), conversa (chat) e fala a resposta (TTS). Tudo degrada: sem STT/TTS, o texto
// digitado continua funcionando. O estado de conversa (histórico) vive aqui (memória de sessão).

export type NexusStatus = 'idle' | 'listening' | 'thinking' | 'speaking';

export interface NexusTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface PendingConfirmation {
  token: string;
  label: string;
}

interface ChatResponse {
  text: string;
  pending: { token: string; label: string } | null;
}

export function useVoice() {
  const [status, setStatus] = useState<NexusStatus>('idle');
  const [turns, setTurns] = useState<NexusTurn[]>([]);
  const [pending, setPending] = useState<PendingConfirmation | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mediaRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const turnsRef = useRef<NexusTurn[]>([]);
  turnsRef.current = turns;

  const speak = useCallback(async (text: string) => {
    try {
      const res = await fetch('/api/nexus/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      if (!res.ok) return; // 501 = TTS off → silencioso (texto já está na tela)
      const buf = await res.arrayBuffer();
      const url = URL.createObjectURL(new Blob([buf], { type: 'audio/mpeg' }));
      const audio = new Audio(url);
      setStatus('speaking');
      audio.onended = () => {
        URL.revokeObjectURL(url);
        setStatus('idle');
      };
      await audio.play();
    } catch {
      setStatus('idle');
    }
  }, []);

  const sendMessage = useCallback(
    async (message: string) => {
      const text = message.trim();
      if (!text) return;
      setError(null);
      setTurns((t) => [...t, { role: 'user', text }]);
      setStatus('thinking');
      try {
        const res = await fetch('/api/nexus/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: text, history: turnsRef.current }),
        });
        if (!res.ok) throw new Error('chat falhou');
        const data = (await res.json()) as ChatResponse;
        setTurns((t) => [...t, { role: 'assistant', text: data.text }]);
        setPending(data.pending ? { token: data.pending.token, label: data.pending.label } : null);
        await speak(data.text);
      } catch {
        setError('Não consegui falar com o Nexus.');
        setStatus('idle');
      }
    },
    [speak],
  );

  const confirm = useCallback(async () => {
    if (!pending) return;
    try {
      const res = await fetch('/api/nexus/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: pending.token }),
      });
      const ok = res.ok;
      setTurns((t) => [
        ...t,
        { role: 'assistant', text: ok ? `✅ Enfileirado: ${pending.label}.` : '❌ Falha ao enfileirar.' },
      ]);
    } finally {
      setPending(null);
    }
  }, [pending]);

  const cancel = useCallback(() => setPending(null), []);

  const finishRecording = useCallback(async (audio: Blob) => {
    setStatus('thinking');
    try {
      const form = new FormData();
      form.append('audio', audio, 'audio.webm');
      const res = await fetch('/api/nexus/stt', { method: 'POST', body: form });
      if (res.status === 501) {
        setError('Voz indisponível — digite sua mensagem.');
        setStatus('idle');
        return;
      }
      if (!res.ok) throw new Error('stt falhou');
      const { text } = (await res.json()) as { text: string };
      if (text) await sendMessage(text);
      else setStatus('idle');
    } catch {
      setError('Não consegui transcrever o áudio.');
      setStatus('idle');
    }
  }, [sendMessage]);

  const stopListening = useCallback(() => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    analyserRef.current = null;
    if (mediaRef.current?.state === 'recording') mediaRef.current.stop();
  }, []);

  const startListening = useCallback(async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      mediaRef.current = recorder;
      chunksRef.current = [];
      recorder.ondataavailable = (e) => e.data.size > 0 && chunksRef.current.push(e.data);
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        void finishRecording(new Blob(chunksRef.current, { type: 'audio/webm' }));
      };
      recorder.start();
      setStatus('listening');

      // VAD: auto-stop após silêncio (best-effort; manual stop sempre disponível).
      const ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      ctx.createMediaStreamSource(stream).connect(analyser);
      analyserRef.current = analyser;
      const buf = new Float32Array(analyser.fftSize);
      let hadSpeech = false;
      let silenceStartedAt: number | null = null;
      const tick = () => {
        if (!analyserRef.current) return;
        analyser.getFloatTimeDomainData(buf);
        const now = performance.now();
        if (isSpeech(rms(buf))) {
          hadSpeech = true;
          silenceStartedAt = null;
        } else if (silenceStartedAt === null) {
          silenceStartedAt = now;
        }
        if (shouldStop({ hadSpeech, silenceStartedAt, now })) {
          void ctx.close();
          stopListening();
          return;
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      setError('Sem acesso ao microfone — use o texto.');
      setStatus('idle');
    }
  }, [finishRecording, stopListening]);

  return {
    status,
    turns,
    pending,
    error,
    startListening,
    stopListening,
    sendMessage,
    confirm,
    cancel,
  };
}
