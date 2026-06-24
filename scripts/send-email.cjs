// send-email.cjs — notificação por email via Resend (Onda 9, SPEC-014). OPCIONAL e best-effort:
// sem RESEND_API_KEY, o caller (tick) já cai em log-only. Sem SDK — chama a REST API com fetch nativo
// (Node 22). Nunca inclui PII; o corpo é o texto da narração + link.
//
// Uso (lib): const { sendEmail } = require('./send-email.cjs')

'use strict';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Envia um email via Resend. Lança em configuração ausente/destino inválido/erro de API — o caller
 * trata como best-effort (degrada para log). Retorna o id da mensagem em sucesso.
 */
async function sendEmail({ to, subject, text }) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw new Error('RESEND_API_KEY ausente');
  if (!to || !EMAIL_RE.test(String(to))) throw new Error('destinatário inválido');

  const from = process.env.AUTONOMOUS_FROM_EMAIL || 'Nexus <nexus@example.com>';
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [String(to)],
      subject: String(subject || 'Nexus').slice(0, 200),
      text: String(text || '').slice(0, 4000),
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Resend falhou (${res.status}): ${body.slice(0, 160)}`);
  }
  const data = await res.json().catch(() => ({}));
  return data && data.id ? data.id : null;
}

module.exports = { sendEmail };
