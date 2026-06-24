// screenshot-page.cjs — captura de tela com SSRF-guard (Onda 9, ADR-0020 / SPEC-014).
// Usado na fase `reviewing` do modo autônomo: tira um screenshot da página publicada para a review.
// SSRF é o risco central — só navega para https + host *.example.com, sem credenciais/IP/loopback.
// CommonJS (.cjs) porque o runner usa Playwright via require; degrada se Playwright não existir.
//
// Uso (CLI): node scripts/screenshot-page.cjs --url https://x.example.com --out /tmp/x.png
// Uso (lib): const { isSafeUrl, screenshot } = require('./screenshot-page.cjs')

'use strict';

/** Sufixo de domínio permitido (placeholder do template; trocar ao operar com domínio real). */
const ALLOWED_SUFFIX = '.example.com';

// Bloqueia IP literal (v4) e nomes de host internos óbvios.
const IPV4_RE = /^\d{1,3}(\.\d{1,3}){3}$/;
const BLOCKED_HOSTS = new Set(['localhost', '127.0.0.1', '0.0.0.0', '::1', 'metadata.google.internal']);

/**
 * URL é segura para captura? https + host terminando no sufixo permitido, sem credenciais embutidas,
 * sem IP/loopback/host interno. Qualquer dúvida → false (na dúvida, recusa — SPEC §11).
 */
function isSafeUrl(raw) {
  let u;
  try {
    u = new URL(String(raw));
  } catch {
    return false;
  }
  if (u.protocol !== 'https:') return false;
  if (u.username || u.password) return false;
  const host = u.hostname.toLowerCase();
  if (BLOCKED_HOSTS.has(host)) return false;
  if (IPV4_RE.test(host)) return false;
  if (host.includes(':')) return false; // IPv6 literal
  return host.endsWith(ALLOWED_SUFFIX);
}

/**
 * Captura a página em `url` para `outPath` (PNG). Lança se a URL não passar no SSRF-guard ou se o
 * Playwright não estiver disponível. O caller (tick) trata como best-effort (degrada).
 */
async function screenshot({ url, outPath, timeoutMs = 15000 }) {
  if (!isSafeUrl(url)) throw new Error(`SSRF-guard: url não permitida: ${url}`);

  let chromium;
  try {
    ({ chromium } = require('playwright'));
  } catch {
    throw new Error('playwright indisponível (captura é ponto de extensão do runner)');
  }

  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage();
    await page.goto(url, { waitUntil: 'networkidle', timeout: timeoutMs });
    await page.screenshot({ path: outPath, fullPage: true });
    return outPath;
  } finally {
    await browser.close();
  }
}

module.exports = { isSafeUrl, screenshot, ALLOWED_SUFFIX };

// CLI
if (require.main === module) {
  const arg = (f) => {
    const i = process.argv.indexOf(f);
    return i >= 0 ? process.argv[i + 1] : undefined;
  };
  const url = arg('--url');
  const out = arg('--out') || '/tmp/screenshot.png';
  if (!url) {
    console.error('uso: node screenshot-page.cjs --url <https://x.example.com> --out <path.png>');
    process.exit(2);
  }
  screenshot({ url, outPath: out })
    .then((p) => {
      console.log(JSON.stringify({ ok: true, path: p }));
    })
    .catch((e) => {
      console.error(`screenshot-page: ${String(e.message || e)}`);
      process.exit(1);
    });
}
