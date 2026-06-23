#!/usr/bin/env bash
# publish-landing-page.sh — serializa o rascunho do banco, builda o template static-export e faz
# deploy no Cloudflare Pages (Onda 8 — ADR-0012/0017). Idempotente o suficiente para re-rodar.
#
# Uso: publish-landing-page.sh <subdomain> <cloudflare-project-name>
#
# Importante: o build roda numa cópia do _template FORA do monorepo (mktemp). Instalar o template
# dentro do repo faz o npm injetar uma dep `file:../..` no lockfile — por isso a cópia isolada.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

SUBDOMAIN="${1:-}"
CF_PROJECT="${2:-}"
if [[ -z "$SUBDOMAIN" || -z "$CF_PROJECT" ]]; then
  echo "uso: publish-landing-page.sh <subdomain> <cloudflare-project-name>" >&2
  exit 2
fi
if [[ ! "$SUBDOMAIN" =~ ^[a-z0-9-]+$ ]]; then
  echo "publish: subdomain inválido: $SUBDOMAIN" >&2
  exit 2
fi

BUILD_DIR="$(mktemp -d)"
cleanup() { rm -rf "$BUILD_DIR"; }
trap cleanup EXIT

echo "publish: build dir $BUILD_DIR" >&2

# 1) Cópia isolada do template (sem node_modules/.next/out/lockfile).
cp -R "$REPO_ROOT/landing-pages/_template/." "$BUILD_DIR/"
rm -rf "$BUILD_DIR/node_modules" "$BUILD_DIR/.next" "$BUILD_DIR/out" "$BUILD_DIR/package-lock.json"

# 2) Serializa o ContentDoc do banco → content/* dentro da cópia (tsx + @template/lp-render).
( cd "$REPO_ROOT" && npx --yes tsx scripts/serialize-landing-page.ts --subdomain "$SUBDOMAIN" --out "$BUILD_DIR" )

# 3) Instala e builda o static export.
( cd "$BUILD_DIR" && npm install --silent && npm run build )

# 4) Deploy no Cloudflare Pages (preview). Requer CLOUDFLARE_API_TOKEN/ACCOUNT_ID no ambiente.
( cd "$BUILD_DIR" && npx --yes wrangler pages deploy out --project-name "$CF_PROJECT" --branch preview )

echo "publish: deploy de $SUBDOMAIN concluído (projeto $CF_PROJECT)" >&2
