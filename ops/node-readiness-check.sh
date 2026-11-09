#!/usr/bin/env bash
# Verifica o processo já em execução; nunca arranca um segundo servidor.
set -Eeuo pipefail
umask 027
APP_ROOT="${APP_ROOT:-/opt/pga}"
APP_ENV_FILE="${APP_ENV_FILE:-/etc/pga/app.env}"
export PM2_HOME="${PM2_HOME:-/var/lib/pga/.pm2}"
URL="${1:-${DEPLOY_HEALTH_URL:-http://127.0.0.1:3000/api/health/ready}}"
ATTEMPTS="${HEALTH_ATTEMPTS:-12}"
INTERVAL="${HEALTH_INTERVAL_SECONDS:-5}"
TIMEOUT="${HEALTH_TIMEOUT_SECONDS:-3}"
[[ "$ATTEMPTS" =~ ^[1-9][0-9]*$ && "$INTERVAL" =~ ^[0-9]+$ && "$TIMEOUT" =~ ^[1-9][0-9]*$ ]] || { echo "Parâmetros health inválidos" >&2; exit 2; }
[[ -L "$APP_ROOT/current" && -f "$APP_ROOT/current/dist/index.js" ]] || { echo "FALHA: current/dist incompleto" >&2; exit 1; }
[[ -r "$APP_ENV_FILE" ]] || { echo "FALHA: app.env sem permissão" >&2; exit 1; }
for tool in node curl; do command -v "$tool" >/dev/null || { echo "FALHA: $tool em falta" >&2; exit 1; }; done
[[ "$(node -p 'process.platform + "/" + process.arch + "/" + process.versions.node.split(".")[0]')" == linux/x64/22 ]] || { echo "FALHA: exige Node 22 Linux x64" >&2; exit 1; }
# Deploy exige readiness no nó local, não WAF/VIP nem proxy: proibir credenciais/host externo.
node --input-type=module - "$URL" <<'JS'
const u = new URL(process.argv[2]);
if (u.protocol !== 'http:' || !['127.0.0.1', '[::1]', 'localhost'].includes(u.hostname)
    || u.username || u.password || u.pathname !== '/api/health/ready' || u.search || u.hash) {
  throw new Error('Health deve ser http://loopback:porta/api/health/ready, sem credenciais');
}
JS
for ((attempt = 1; attempt <= ATTEMPTS; attempt++)); do
  # curl ignora HTTPS_PROXY/ALL_PROXY para não enviar o health ao Squid; não imprime respostas internas.
  if curl --noproxy '*' --fail --silent --show-error --connect-timeout "$TIMEOUT" --max-time "$TIMEOUT" "$URL" >/dev/null; then
    echo "OK: North Start pronto no nó local (tentativa $attempt)."
    exit 0
  fi
  echo "Prontidão ainda indisponível ($attempt/$ATTEMPTS)" >&2
  if (( attempt < ATTEMPTS )); then sleep "$INTERVAL"; fi
done
echo "FALHA: o nó não ficou ready." >&2
exit 1
