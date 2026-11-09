#!/usr/bin/env bash
# North Start / PGA: sem Git, pnpm, backups de BD ou rede externa no App server.
set -Eeuo pipefail
umask 027
release_fail() { echo "ERRO: $*" >&2; return 1; }
release_configure() {
  APP_ROOT="${APP_ROOT:-/opt/pga}"
  APP_ENV_FILE="${APP_ENV_FILE:-/etc/pga/app.env}"
  APP_PM2_NAME="${APP_PM2_NAME:-${WATCHDOG_APP_NAME:-pga}}"
  export PM2_HOME="${PM2_HOME:-/var/lib/pga/.pm2}" APP_ROOT APP_ENV_FILE APP_PM2_NAME
  RELEASES_DIR="$APP_ROOT/releases"
  CURRENT_LINK="$APP_ROOT/current"
  HEALTH_URL="${DEPLOY_HEALTH_URL:-http://127.0.0.1:3000/api/health/ready}"
  [[ "$APP_ROOT" == /* && "$APP_ENV_FILE" == /* ]] || release_fail "APP_ROOT e APP_ENV_FILE devem ser absolutos"
  [[ -r "$APP_ENV_FILE" && -f "$APP_ENV_FILE" ]] || release_fail "app.env inexistente ou sem permissão"
  for tool in node python3 pm2 curl flock sha256sum; do command -v "$tool" >/dev/null || release_fail "$tool em falta"; done
  [[ "$(node -p 'process.platform + "/" + process.arch + "/" + process.versions.node.split(".")[0]')" == linux/x64/22 ]] || release_fail "Runtime exige Node 22 Linux x64"
  [[ "$APP_PM2_NAME" =~ ^[A-Za-z0-9._-]+$ ]] || release_fail "APP_PM2_NAME inválido"
  mkdir -p "$RELEASES_DIR"
  [[ ! -L "$RELEASES_DIR" && ! -L "$APP_ROOT" ]] || release_fail "APP_ROOT/releases não podem ser symlinks"
  RELEASES_DIR="$(realpath "$RELEASES_DIR")"
  [[ ! -e "$CURRENT_LINK" || -L "$CURRENT_LINK" ]] || release_fail "current deve ser symlink"
  exec 9>"$APP_ROOT/.release.lock"
  flock -n 9 || release_fail "Deploy/rollback já em curso neste nó"
}
release_valid_installed() {
  local target="${1:-}" real
  [[ -n "$target" && -d "$target" && ! -L "$target" ]] || return 1
  real="$(realpath "$target")"
  [[ "$real" == "$RELEASES_DIR/"* && "$(dirname "$real")" == "$RELEASES_DIR" ]] || return 1
  [[ -f "$real/dist/index.js" && -f "$real/ecosystem.config.cjs" && -d "$real/node_modules" ]] || return 1
  [[ -f "$real/RELEASE" && -f "$real/.archive-sha256" && -f "$real/ops/node-readiness-check.sh" ]] || return 1
}
release_switch() {
  local target="$1" temporary
  temporary="$(mktemp -d "$APP_ROOT/.switch.XXXXXXXX")" || return 1
  ln -s "$target" "$temporary/link" || { rmdir "$temporary"; return 1; }
  mv -Tf "$temporary/link" "$CURRENT_LINK" || { rm -f "$temporary/link"; rmdir "$temporary"; return 1; }
  rmdir "$temporary" || return 1
}
release_reload() {
  # Passar o caminho real evita PM2 reutilizar um cwd antigo quando current muda.
  APP_CURRENT_PATH="$1" APP_ENV_FILE="$APP_ENV_FILE" APP_PM2_NAME="$APP_PM2_NAME" WATCHDOG_APP_NAME="$APP_PM2_NAME" \
    pm2 startOrReload "$1/ecosystem.config.cjs" --only "$APP_PM2_NAME" --env production --update-env
}
release_health() {
  APP_ROOT="$APP_ROOT" APP_ENV_FILE="$APP_ENV_FILE" DEPLOY_HEALTH_URL="$HEALTH_URL" \
    bash "$1/ops/node-readiness-check.sh" "$HEALTH_URL"
}
release_record() {
  local name="$1" value="$2" temp
  temp="$(mktemp "$APP_ROOT/.state.XXXXXXXX")" || return 1
  printf '%s\n' "$value" > "$temp" || { rm -f "$temp"; return 1; }
  mv -Tf "$temp" "$APP_ROOT/$name" || { rm -f "$temp"; return 1; }
}
release_extract() {
  # Copiar antes de verificar reduz TOCTOU: o extrator lê a cópia privada validada.
  local archive="$1" checksum="$2" target="$3" expected actual private
  [[ -f "$archive" && ! -L "$archive" ]] || release_fail "Tarball local inválido"
  if [[ "$checksum" =~ ^[a-fA-F0-9]{64}$ ]]; then
    expected="${checksum,,}"
  else
    [[ -r "$checksum" && -f "$checksum" ]] || release_fail "Checksum obrigatório: ficheiro .sha256 ou digest SHA-256"
    expected="$(python3 - "$checksum" "$(basename "$archive")" <<'PY'
import pathlib, re, sys
lines = pathlib.Path(sys.argv[1]).read_text().splitlines()
if len(lines) != 1:
    raise SystemExit('Checksum deve ter uma única linha')
m = re.fullmatch(r'([a-fA-F0-9]{64})[ \t]+[ *]?([^/\\\r\n]+)', lines[0])
if not m or m[2] != sys.argv[2]:
    raise SystemExit('Checksum inválido ou nome do tarball diferente')
print(m[1].lower())
PY
)" || return 1
  fi
  [[ -d "$target" && ! -L "$target" && -z "$(find "$target" -mindepth 1 -maxdepth 1 -print -quit)" ]] || release_fail "Extração exige diretório temporário vazio"
  private="$(mktemp "${TMPDIR:-/tmp}/north-start-archive.XXXXXXXX")"
  cp -- "$archive" "$private"
  actual="$(sha256sum "$private" | cut -d ' ' -f1)"
  if [[ "$actual" != "$expected" ]]; then rm -f "$private"; release_fail "SHA-256 incorreto; nada foi ativado"; return 1; fi
  local result=0
  python3 - "$private" "$target" <<'PY' || result=$?
import hashlib, json, os, pathlib, posixpath, shutil, stat, sys, tarfile
root = pathlib.Path(sys.argv[2]).resolve()
max_members = int(os.environ.get('RELEASE_MAX_MEMBERS', '200000'))
max_bytes = int(os.environ.get('RELEASE_MAX_BYTES', str(4 * 1024**3)))
allowed_roots = {'dist', 'node_modules', 'package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml', '.pnpmfile.cjs', 'ecosystem.config.cjs', 'ops',
                 'handover', 'docs', 'patches', 'RELEASE', 'RELEASE_MANIFEST.json', 'NATIVE_MODULES.txt'}
def reject(message):
    raise ValueError('Artefacto rejeitado: ' + message)
def member_name(raw):
    if raw.startswith('/') or '\\' in raw or any(ord(c) < 32 or ord(c) == 127 for c in raw):
        reject('caminho absoluto, separador ou carácter de controlo')
    bits = raw.split('/')
    if '..' in bits:
        reject('path traversal ../')
    name = posixpath.normpath(raw)
    if name == '.':
        return None
    if len(name) > 4096 or name.split('/')[0] not in allowed_roots:
        reject('caminho fora da allowlist: ' + name)
    # Só templates explicitamente aprovados; não documentação/dados genéricos.
    if name.startswith('docs/') and name not in {'docs/templates', 'docs/templates/leed-site-reports',
        'docs/templates/leed-site-reports/ESQPLANSIN02.docx', 'docs/templates/leed-site-reports/IAQPLANSIN02.docx'}:
        reject('documento não aprovado: ' + name)
    if name.split('/')[0] != 'node_modules':
        if any(p == '.git' or p.startswith('.env') or p.lower().endswith(('.pem', '.key', '.p12', '.pfx', '.log')) for p in name.split('/')):
            reject('configuração privada/log não permitido')
        if name.startswith('ops/') and not (name.endswith(('.sh', '.mjs', '.ts', '.example', '.service', '.service.template', '.timer', '.conf')) or name in {'ops/systemd', 'ops/nginx', 'ops/tests'}):
            reject('ficheiro ops não aprovado: ' + name)
    return name
try:
    with tarfile.open(sys.argv[1], 'r:gz') as archive:
        entries = {}
        total = 0
        for index, m in enumerate(archive):
            if index >= max_members:
                reject('excede limite de entradas')
            name = member_name(m.name)
            if name is None:
                if not m.isdir(): reject('entrada raiz não é diretório')
                continue
            if name in entries: reject('entrada duplicada: ' + name)
            if not (m.isdir() or m.isfile() or m.issym()): reject('hardlink/dispositivo/FIFO não permitido')
            if m.size < 0: reject('tamanho negativo')
            total += m.size
            if total > max_bytes: reject('excede limite de bytes')
            if m.issym():
                if not m.linkname or m.linkname.startswith('/') or '\\' in m.linkname or any(ord(c) < 32 or ord(c) == 127 for c in m.linkname):
                    reject('symlink absoluto ou inválido')
                resolved = posixpath.normpath(posixpath.join(posixpath.dirname(name), m.linkname))
                if resolved in {'.', '..'} or resolved.startswith('../'): reject('symlink escapa à release')
            entries[name] = m
        # Nenhuma entrada pode ser extraída ATRAVÉS de symlink ou ficheiro, mesmo dentro da release.
        for name in entries:
            parent = posixpath.dirname(name)
            while parent:
                if parent in entries and not entries[parent].isdir(): reject('ancestral não é diretório: ' + parent)
                parent = posixpath.dirname(parent)
        for name, m in entries.items():
            dest = root / name
            if m.isdir(): dest.mkdir(parents=True, exist_ok=True)
            elif m.isfile():
                dest.parent.mkdir(parents=True, exist_ok=True)
                with archive.extractfile(m) as source, dest.open('xb') as out:
                    shutil.copyfileobj(source, out)
                dest.chmod(0o750 if m.mode & stat.S_IXUSR else 0o640)
        # Criar links só após escrever todos os ficheiros e nunca seguir links durante extração.
        for name, m in entries.items():
            if m.issym():
                dest = root / name
                dest.parent.mkdir(parents=True, exist_ok=True)
                dest.symlink_to(m.linkname)
        for name, m in entries.items():
            if m.issym():
                try: resolved = (root / name).resolve(strict=True)
                except (OSError, RuntimeError): reject('symlink quebrado ou ciclo: ' + name)
                if not resolved.is_relative_to(root) or resolved == root: reject('cadeia de symlinks escapa à release')
        for p in root.rglob('*'):
            if p.is_dir() and not p.is_symlink(): p.chmod(0o750)
    for required in ['dist/index.js', 'dist/public/index.html', 'package.json', 'pnpm-lock.yaml', 'ecosystem.config.cjs',
                     'ops/node-readiness-check.sh', 'ops/deploy-release.sh', 'ops/rollback-to-previous.sh',
                     'handover/database-fresh-start/validate-baseline.mjs', 'RELEASE', 'RELEASE_MANIFEST.json', 'NATIVE_MODULES.txt']:
        p = root / required
        if not p.is_file() or p.is_symlink(): reject('ficheiro obrigatório em falta/é symlink: ' + required)
    if not (root / 'node_modules').is_dir() or (root / 'node_modules').is_symlink(): reject('node_modules incompleto')
    release = json.loads((root / 'RELEASE').read_text())
    commit = release.get('commit', '')
    import re
    if not re.fullmatch('[a-f0-9]{40}', commit): reject('commit inválido em RELEASE')
    validation = release.get('validation', {})
    if release.get('format') != 1 or release.get('application') != 'North Start' or release.get('infrastructure') != 'pga': reject('formato/identidade de RELEASE inválido')
    if release.get('platform') != 'linux' or release.get('arch') != 'x64' or not re.match(r'^v?22\.', release.get('node', '')): reject('target exige Node 22 Linux x64')
    if validation.get('status') != 'passed' or validation.get('commit') != commit: reject('validação não aprovada/commit diferente')
    if not re.fullmatch('[a-f0-9]{64}', release.get('source_archive_sha256', '')) or validation.get('source_archive_sha256') != release.get('source_archive_sha256'): reject('digest da validação inválido')
    for command in ['pnpm install --frozen-lockfile', 'pnpm check', 'pnpm test', 'pnpm build']:
        if command not in validation.get('commands', []): reject('prova de comando ausente: ' + command)
    manifest = json.loads((root / 'RELEASE_MANIFEST.json').read_text())
    actual = {}
    for p in root.rglob('*'):
        name = str(p.relative_to(root))
        if name == 'RELEASE_MANIFEST.json': continue
        if p.is_symlink(): actual[name] = {'type': 'symlink', 'target': os.readlink(p)}
        elif p.is_file():
            with p.open('rb') as stream: digest = hashlib.file_digest(stream, 'sha256').hexdigest()
            actual[name] = {'type': 'file', 'sha256': digest, 'executable': bool(p.stat().st_mode & stat.S_IXUSR)}
        elif p.is_dir(): actual[name] = {'type': 'directory'}
    if actual != manifest: reject('manifesto SHA-256/conteúdo não corresponde')
    print('Tarball/manifesto aprovados: ' + commit)
except Exception as e:
    print(str(e), file=sys.stderr)
    sys.exit(1)
PY
  rm -f "$private"
  [[ "$result" == 0 ]] || return "$result"
  RELEASE_ARCHIVE_SHA="$actual"
}
# Interface interna finita para o round-trip do build e drills; nunca ativa processos.
if [[ "${RELEASE_LIBRARY_ONLY:-false}" == true ]]; then return 0; fi
if [[ "${RELEASE_EXTRACT_ONLY:-false}" == true ]]; then
  [[ $# == 3 ]] || { release_fail "Modo extração exige tarball checksum diretório-vazio"; exit 2; }
  release_extract "$1" "$2" "$3"
  exit 0
fi
[[ $# -ge 1 && $# -le 2 ]] || { release_fail "Uso: deploy-release.sh <tar-local> [ficheiro.sha256|digest]"; exit 2; }
ARCHIVE="$(realpath "$1")"
CHECKSUM="${2:-${1}.sha256}"
release_configure
PREVIOUS_RELEASE=""
if [[ -L "$CURRENT_LINK" ]]; then
  PREVIOUS_RELEASE="$(readlink -f "$CURRENT_LINK" 2>/dev/null || true)"
  release_valid_installed "$PREVIOUS_RELEASE" || { release_fail "current inválido/fora de releases"; exit 1; }
fi
STAGE="$(mktemp -d "$RELEASES_DIR/.incoming.XXXXXXXX")"
SWITCHED=0
cleanup_deploy() {
  local rc=$?
  trap - EXIT INT TERM
  if [[ "$SWITCHED" == 1 && "$rc" != 0 ]]; then
    echo "Deployment falhou; recuperação local iniciada" >&2
    if [[ -n "$PREVIOUS_RELEASE" ]]; then
      if release_switch "$PREVIOUS_RELEASE" && release_reload "$PREVIOUS_RELEASE" && release_health "$PREVIOUS_RELEASE" && pm2 save; then
        echo "Rollback automático aprovado: $PREVIOUS_RELEASE" >&2
      else echo "CRÍTICO: rollback não recuperou; retirar nó do balanceador e intervenção IT" >&2; fi
    else
      rm -f "$CURRENT_LINK"
      pm2 delete "$APP_PM2_NAME" || true
      pm2 save || true
      echo "Primeira instalação falhou; current removido, não existe versão anterior" >&2
    fi
  fi
  if [[ -d "$STAGE" ]]; then
    find "$STAGE" -type d -exec chmod u+w {} + || true
    rm -rf "$STAGE"
  fi
  exit "$rc"
}
trap cleanup_deploy EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
release_extract "$ARCHIVE" "$CHECKSUM" "$STAGE"
COMMIT="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["commit"])' "$STAGE/RELEASE")"
NEW_RELEASE="$RELEASES_DIR/$COMMIT"
[[ ! -e "$NEW_RELEASE" && ! -L "$NEW_RELEASE" ]] || { release_fail "Release imutável já existe: $COMMIT (não sobrescrever)"; exit 1; }
printf '%s\n' "$RELEASE_ARCHIVE_SHA" > "$STAGE/.archive-sha256"
# Read-only para a aplicação; administração do filesystem continua a ser responsabilidade IT.
find "$STAGE" -type f -exec chmod a-w {} +
find "$STAGE" -type d -exec chmod 0550 {} +
mv -T "$STAGE" "$NEW_RELEASE"
SWITCHED=1
release_switch "$NEW_RELEASE"
release_reload "$NEW_RELEASE"
release_health "$NEW_RELEASE"
pm2 save
if [[ -n "$PREVIOUS_RELEASE" ]]; then release_record previous-stable-release "$PREVIOUS_RELEASE"; fi
release_record last-stable-release "$NEW_RELEASE"
SWITCHED=0
echo "Deployment aprovado: $COMMIT; tarball de entrada preservado"
# Não apagar versões automaticamente: retenção explícita IT deve proteger current/previous.
