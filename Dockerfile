# Runner headless da agência (Onda 3 — ADR-0001).
# Roda supercronic (cron) + claude -p (skills headless). SEM superfície HTTP pública.
FROM node:22-slim

# Ferramentas de sistema: curl/jq (REST nos scripts shell), python3 (emit/hook), git, tini (PID 1),
# ca-certificates (TLS) e libs base que o Chromium do Playwright precisa (Onda 9).
RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates curl jq git tini python3 bash \
    && rm -rf /var/lib/apt/lists/*

# supercronic: cron friendly-a-container (loga em stdout, sem PID 1 zumbi). Versão+sha pinados.
ENV SUPERCRONIC_VERSION=v0.2.29 \
    SUPERCRONIC_SHA1SUM=cd48d45c4b10f3f0bfdd3a57d054cd05ac96812b \
    SUPERCRONIC=supercronic-linux-amd64
RUN curl -fsSLO "https://github.com/aptible/supercronic/releases/download/${SUPERCRONIC_VERSION}/${SUPERCRONIC}" \
    && echo "${SUPERCRONIC_SHA1SUM}  ${SUPERCRONIC}" | sha1sum -c - \
    && chmod +x "${SUPERCRONIC}" \
    && mv "${SUPERCRONIC}" "/usr/local/bin/supercronic"

# CLIs globais: Claude Code (skills headless), wrangler (deploy de LP — Onda 8), tsx (serializer),
# playwright (screenshots do modo autônomo — Onda 9).
RUN npm install -g \
      @anthropic-ai/claude-code \
      wrangler \
      tsx \
      playwright \
    && npx --yes playwright install --with-deps chromium

WORKDIR /app
COPY . /app

# Scripts do runner com bit de execução (o repo usa LF via .gitattributes — não converter).
RUN chmod +x /app/scripts/*.sh /app/scripts/*.py /app/.claude/hooks/*.py 2>/dev/null || true

# OAuth do Claude Code CLI vive aqui e é persistido por VOLUME (fly.toml [mounts]) — login uma vez.
ENV CLAUDE_CONFIG_DIR=/root/.claude \
    TZ=America/Sao_Paulo \
    RUNNER_LOG_DIR=/app/logs \
    RUNNER_LOCK_DIR=/tmp/agent-jobs.lock

# tini reapeia zumbis; supercronic lê o crontab versionado e dispara os ticks.
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["supercronic", "/app/crontab"]
