#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

# Apenas prepara o serviço contínuo do watchdog; nunca instala timers de lembretes.
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
APP_USER="${APP_USER:-plataforma}"
APP_ROOT="${APP_ROOT:-/opt/plataforma-ambiental}"
APP_ENV_DIR="${APP_ENV_DIR:-/etc/plataforma-ambiental}"
APP_ENV_FILE="${APP_ENV_FILE:-${APP_ENV_DIR}/app.env}"
PM2_HOME="${PM2_HOME:-/home/plataforma/.pm2}"
WATCHDOG_STATE_DIR="${WATCHDOG_STATE_DIR:-/var/lib/plataforma-watchdog}"
WATCHDOG_STATE_FILE="${WATCHDOG_STATE_FILE:-${WATCHDOG_STATE_DIR}/state.json}"
INCIDENT_ROOT="${INCIDENT_ROOT:-${WATCHDOG_STATE_DIR}/incidents}"
BACKUP_ROOT="${BACKUP_ROOT:-/var/backups/plataforma-ambiental}"
BACKUP_ENABLED="${BACKUP_ENABLED:-true}"
WATCHDOG_APP_NAME="${WATCHDOG_APP_NAME:-plataforma-ambiental}"
ROLLBACK_SCRIPT="${ROLLBACK_SCRIPT:-${APP_ROOT}/current/ops/rollback-to-previous.sh}"
export APP_USER APP_ROOT APP_ENV_DIR APP_ENV_FILE PM2_HOME WATCHDOG_STATE_DIR
export WATCHDOG_STATE_FILE INCIDENT_ROOT BACKUP_ROOT BACKUP_ENABLED WATCHDOG_APP_NAME ROLLBACK_SCRIPT

case "${1:-}" in
  ""|--render-only) ;;
  *) echo "Uso: $0 [--render-only]" >&2; exit 2 ;;
esac
command -v node >/dev/null || { echo "Node.js é necessário para gerar a unit" >&2; exit 2; }

TEMP_DIR="$(mktemp -d)"
trap 'rm -rf -- "$TEMP_DIR"' EXIT
# Não faz source de ficheiros de ambiente como root. Validação restritiva impede
# injeção de diretivas systemd/linhas de ambiente através dos parâmetros.
node --input-type=module - "$SCRIPT_DIR/systemd/plataforma-watchdog.service.template" "$TEMP_DIR" <<'NODE'
import fs from 'node:fs';
import path from 'node:path';
const env = process.env;
const names = ['APP_USER', 'APP_ROOT', 'APP_ENV_DIR', 'APP_ENV_FILE', 'PM2_HOME',
  'WATCHDOG_STATE_DIR', 'WATCHDOG_STATE_FILE', 'INCIDENT_ROOT', 'BACKUP_ROOT',
  'BACKUP_ENABLED', 'WATCHDOG_APP_NAME', 'ROLLBACK_SCRIPT'];
for (const name of names) {
  const value = env[name];
  if (name === 'BACKUP_ENABLED') {
    if (!['true', 'false'].includes(value)) throw new Error('BACKUP_ENABLED deve ser true ou false');
  } else if (name === 'APP_USER' || name === 'WATCHDOG_APP_NAME') {
    if (!/^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/.test(value)) throw new Error(`${name} inválido`);
  } else {
    if (!/^\/[a-zA-Z0-9_./-]+$/.test(value) || value === '/' || value.split('/').includes('..')) {
      throw new Error(`${name} deve ser um caminho absoluto sem espaços, '..' ou caracteres especiais`);
    }
    // Falhar em vez de instalar uma configuração que depois não possa escrever.
    if (['WATCHDOG_STATE_FILE', 'INCIDENT_ROOT'].includes(name) &&
        !value.startsWith(`${env.WATCHDOG_STATE_DIR.replace(/\/$/, '')}/`)) {
      throw new Error(`${name} deve ficar dentro de WATCHDOG_STATE_DIR`);
    }
  }
}
const writable = [env.WATCHDOG_STATE_DIR, env.PM2_HOME, env.APP_ROOT];
if (env.BACKUP_ENABLED === 'true') writable.push(env.BACKUP_ROOT);
const values = { ...env, READ_WRITE_PATHS: writable.join(' ') };
const template = fs.readFileSync(process.argv[2], 'utf8');
const unit = template.replace(/@([A-Z_]+)@/g, (_, key) => {
  if (!values[key]) throw new Error(`Valor do template em falta: ${key}`);
  return values[key];
});
const target = process.argv[3];
fs.writeFileSync(path.join(target, 'plataforma-watchdog.service'), unit, { mode: 0o600 });
fs.writeFileSync(path.join(target, 'watchdog-paths.env'),
  '# Gerido por install-watchdog.sh; voltar a instalar para alterar utilizador/caminhos.\n' +
  names.map(name => `${name}=${env[name]}`).join('\n') + '\n', { mode: 0o600 });
NODE

if [[ "${1:-}" == --render-only ]]; then
  cat "$TEMP_DIR/plataforma-watchdog.service"
  exit 0
fi
if [[ $EUID -ne 0 ]]; then
  echo "Execute com sudo (ou use --render-only para validar sem instalar)" >&2
  exit 2
fi
id "$APP_USER" >/dev/null 2>&1 || { echo "Utilizador aplicacional inexistente: $APP_USER" >&2; exit 2; }
APP_GROUP="$(id -gn "$APP_USER")"
# O template usa o grupo primário do utilizador, não exige grupo homónimo.
sed -i "s/^Group=.*/Group=${APP_GROUP}/" "$TEMP_DIR/plataforma-watchdog.service"
install -d -m 700 -o "$APP_USER" -g "$APP_GROUP" "$WATCHDOG_STATE_DIR" "$INCIDENT_ROOT"
install -d -m 700 -o "$APP_USER" -g "$APP_GROUP" "$PM2_HOME"
if [[ "$BACKUP_ENABLED" == true ]]; then
  install -d -m 700 -o "$APP_USER" -g "$APP_GROUP" "$BACKUP_ROOT"
fi
# Não restringir o diretório de ambiente já existente: a app pode lê-lo como APP_USER.
if [[ ! -d "$APP_ENV_DIR" ]]; then
  install -d -m 750 -o root -g "$APP_GROUP" "$APP_ENV_DIR"
fi
if [[ ! -f "$APP_ENV_DIR/watchdog.env" ]]; then
  install -m 600 -o root -g root "$SCRIPT_DIR/watchdog.env.example" "$APP_ENV_DIR/watchdog.env"
  echo "Preencha $APP_ENV_DIR/watchdog.env antes de iniciar o serviço" >&2
fi
# O segundo EnvironmentFile prevalece sobre caminhos antigos no watchdog.env.
# Nunca contém credenciais; configuração SMTP/GitHub existente fica intacta.
install -m 600 -o root -g root "$TEMP_DIR/watchdog-paths.env" "$APP_ENV_DIR/watchdog-paths.env"
install -m 644 -o root -g root "$TEMP_DIR/plataforma-watchdog.service" /etc/systemd/system/plataforma-watchdog.service
systemctl daemon-reload
systemctl enable plataforma-watchdog.service

echo "Instalação preparada (BACKUP_ENABLED=$BACKUP_ENABLED). Depois de preencher o env: sudo systemctl start plataforma-watchdog"
