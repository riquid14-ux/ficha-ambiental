#!/usr/bin/env bash
# North Start: executar UMA VEZ após integrar e criar o commit limpo, só no laboratório.
set -Eeuo pipefail
umask 027
fail() { echo "ERRO: $*" >&2; exit 1; }
if [[ "${SKIP_VALIDATION:-false}" != false && "${SKIP_VALIDATION:-0}" != 0 ]]; then
  fail "SKIP_VALIDATION não é permitido: não há prova reutilizável do commit exato. Execute este script como a única validação integral após integrar e criar o commit limpo; não corra check/test/build antes."
fi
ROOT="$(git -C "$(dirname "${BASH_SOURCE[0]}")/.." rev-parse --show-toplevel)"
OUT="${1:-${RELEASE_OUTPUT_DIR:-/home/ubuntu/north-start-it/deliverables}}"
[[ $# -le 1 ]] || fail "Uso: build-release.sh [diretório-output-fora-do-repositório]"
for tool in git node pnpm python3 tar sha256sum; do command -v "$tool" >/dev/null || fail "$tool em falta"; done
[[ "$(node -p 'process.platform + "/" + process.arch')" == linux/x64 ]] || fail "Build exige Linux x64"
[[ "$(node -p 'process.versions.node.split(".")[0]')" == 22 ]] || fail "Build exige Node 22"
node -e 'if (!process.report.getReport().header.glibcVersionRuntime) process.exit(1)' || fail "Build exige glibc, não Alpine/musl"
[[ -z "$(git -C "$ROOT" status --porcelain --untracked-files=all)" ]] || fail "Commit não limpo: integrar e fazer commit antes do build (sem bypass)"
COMMIT="$(git -C "$ROOT" rev-parse HEAD)"
TREE="$(git -C "$ROOT" rev-parse 'HEAD^{tree}')"
EXPECTED_PNPM="$(node -e 'let s=JSON.parse(require("fs").readFileSync(process.argv[1])).packageManager || ""; if (!/^pnpm@/.test(s)) process.exit(1); console.log(s.slice(5).split("+")[0])' "$ROOT/package.json")"
[[ "$(pnpm --version)" == "$EXPECTED_PNPM" ]] || fail "pnpm deve ser $EXPECTED_PNPM, conforme packageManager"
mkdir -p "$OUT"
OUT="$(realpath "$OUT")"
[[ "$OUT" != "$ROOT" && "$OUT" != "$ROOT/"* ]] || fail "Output tem de ficar fora do repositório"
WORK="$(mktemp -d "${TMPDIR:-/tmp}/north-start-release.XXXXXXXX")"
cleanup() { rm -rf "$WORK"; }
trap cleanup EXIT
mkdir -p "$WORK/source" "$WORK/store" "$WORK/runtime" "$WORK/home"
# Allowlist de ambiente: não entregar VITE_* secrets nem testar contra URLs de DEV/IT.
# O lab precisa de registry público; não herdar configurações corporativas do runtime.
run_lab() { env -i PATH="$PATH" HOME="$WORK/home" LANG=C.UTF-8 CI=true TMPDIR="${TMPDIR:-/tmp}" "$@"; }
git -C "$ROOT" archive --format=tar HEAD > "$WORK/source.tar"
SOURCE_SHA="$(sha256sum "$WORK/source.tar" | cut -d ' ' -f1)"
tar -xf "$WORK/source.tar" -C "$WORK/source"
VERSION="$(node -p 'JSON.parse(require("fs").readFileSync(process.argv[1])).version' "$WORK/source/package.json")"
[[ "$VERSION" =~ ^[A-Za-z0-9][A-Za-z0-9._+-]{0,79}$ ]] || fail "Versão inválida"
NAME="north-start-release-${VERSION}-${COMMIT}"
[[ ! -e "$OUT/$NAME.tar.gz" && ! -e "$OUT/$NAME.tar.gz.sha256" && ! -e "$OUT/$NAME.build.log" ]] || fail "Output já existe; não sobrescrever uma release"
LOG="$OUT/$NAME.build.log"
exec > >(tee -a "$LOG") 2>&1
echo "North Start — build de $COMMIT; source archive SHA-256 $SOURCE_SHA"
echo "Plataforma $(node -p 'process.platform + "/" + process.arch'), Node $(node --version), pnpm $EXPECTED_PNPM"
cd "$WORK/source"
# Não importa node_modules/dist/.env do workspace. Store dedicado, sem dependências do host.
export CI=true
unset NODE_ENV NODE_PATH
run_lab pnpm install --prod=false --frozen-lockfile --store-dir "$WORK/store" --package-import-method=copy
run_lab pnpm check
run_lab pnpm test --maxWorkers=4 --minWorkers=1
run_lab pnpm build
for required in dist/index.js dist/public/index.html ecosystem.config.cjs ops/deploy-release.sh handover/database-fresh-start/validate-baseline.mjs; do
  [[ -f "$required" ]] || fail "Ficheiro obrigatório em falta: $required"
done
run_lab node handover/database-fresh-start/validate-baseline.mjs
RUNTIME="$WORK/runtime"
cp -a dist package.json pnpm-lock.yaml pnpm-workspace.yaml .pnpmfile.cjs ecosystem.config.cjs ops "$RUNTIME/"
mkdir -p "$RUNTIME/handover"
mkdir -p "$RUNTIME/docs/templates/leed-site-reports"
for template in ESQPLANSIN02.docx IAQPLANSIN02.docx; do
  [[ -f "docs/templates/leed-site-reports/$template" ]] || fail "Template aprovado em falta: $template"
  cp "docs/templates/leed-site-reports/$template" "$RUNTIME/docs/templates/leed-site-reports/"
done
cp -a handover/database-fresh-start "$RUNTIME/handover/"
[[ ! -d patches ]] || cp -a patches "$RUNTIME/"
[[ ! -f handover/RELEASE_OFFLINE.md ]] || cp handover/RELEASE_OFFLINE.md "$RUNTIME/handover/"
cd "$RUNTIME"
# Fresh prod-only tree; inclui todas as dependências opcionais do alvo e .pnpm completo.
# Scripts já foram tratados durante install no laboratório. Nenhuma instalação no App server.
run_lab pnpm install --prod --offline --frozen-lockfile --ignore-scripts --store-dir "$WORK/store" --package-import-method=copy --config.node-linker=isolated --config.virtual-store-dir=node_modules/.pnpm
run_lab node --input-type=module <<'JS'
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const root = process.cwd();
const require = createRequire(path.join(root, 'package.json'));
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
for (const name of Object.keys(pkg.dependencies || {})) {
  // A pasta da dependência deve resolver inteiramente dentro da release.
  const installed = fs.realpathSync(path.join(root, 'node_modules', name));
  if (!installed.startsWith(root + path.sep)) throw new Error('Dependência externa: ' + name);
}
require('mysql2/promise'); require('bcryptjs'); require('dotenv');
const sharp = require('sharp');
const image = await sharp({ create: { width: 2, height: 2, channels: 3, background: '#fff' } }).png().toBuffer();
if (!image.length) throw new Error('Sharp não produziu PNG');
// Canvas nativo é dependência opcional de pdfjs-dist, através de pdf-parse.
const pdfRequire = createRequire(require.resolve('pdf-parse'));
const pdfjsRequire = createRequire(pdfRequire.resolve('pdfjs-dist/package.json'));
const canvas = pdfjsRequire('@napi-rs/canvas');
if (!canvas.createCanvas(2, 2).toBuffer('image/png').length) throw new Error('Canvas nativo falhou');
console.log('Smoke offline: mysql2/bcryptjs/dotenv + sharp PNG + canvas PNG aprovados.');
JS
export RUNTIME COMMIT TREE SOURCE_SHA EXPECTED_PNPM VERSION
python3 <<'PY'
import hashlib, json, os, pathlib, stat, subprocess
root = pathlib.Path(os.environ['RUNTIME']).resolve()
for p in root.rglob('*'):
    if p.is_symlink():
        target = p.resolve(strict=True)
        if not target.is_relative_to(root):
            raise SystemExit('Symlink externo: ' + str(p.relative_to(root)))
    elif not (p.is_file() or p.is_dir()):
        raise SystemExit('Tipo de ficheiro inesperado: ' + str(p))
    rel = p.relative_to(root)
    # Dependencies podem ter fixtures de dados, mas nada do workspace/config privada.
    if rel.parts[0] != 'node_modules' and (p.name == '.git' or p.name.startswith('.env') or p.suffix in ('.pem', '.key', '.p12', '.pfx')):
        raise SystemExit('Configuração privada não pode integrar release: ' + str(rel))
native = sorted(str(p.relative_to(root)) for p in root.rglob('*.node') if not p.is_symlink())
(root / 'NATIVE_MODULES.txt').write_text('\n'.join(native) + '\n')
release = {
    'format': 1, 'application': 'North Start', 'infrastructure': 'pga',
    'version': os.environ['VERSION'], 'commit': os.environ['COMMIT'],
    'git_tree': os.environ['TREE'], 'source_archive_sha256': os.environ['SOURCE_SHA'],
    'built_at_utc': subprocess.check_output(['date', '-u', '+%Y-%m-%dT%H:%M:%SZ'], text=True).strip(),
    'node': subprocess.check_output(['node', '--version'], text=True).strip(),
    'pnpm': os.environ['EXPECTED_PNPM'], 'platform': 'linux', 'arch': 'x64',
    'glibc': subprocess.check_output(['node', '-p', 'process.report.getReport().header.glibcVersionRuntime'], text=True).strip(),
    'validation': {'status': 'passed', 'commit': os.environ['COMMIT'], 'source_archive_sha256': os.environ['SOURCE_SHA'],
                   'commands': ['pnpm install --frozen-lockfile', 'pnpm check', 'pnpm test', 'pnpm build',
                                'node handover/database-fresh-start/validate-baseline.mjs', 'production offline native smoke',
                                'production extracted bundle HTTP process smoke']},
    'native_modules': native, 'runtime_install_required': False
}
(root / 'RELEASE').write_text(json.dumps(release, indent=2) + '\n')
# Um manifesto explícito distingue conteúdo de ficheiros e alvos de symlinks.
manifest = {}
for p in sorted(root.rglob('*')):
    rel = str(p.relative_to(root))
    if p.is_symlink():
        manifest[rel] = {'type': 'symlink', 'target': os.readlink(p)}
    elif p.is_file():
        manifest[rel] = {'type': 'file', 'sha256': hashlib.file_digest(p.open('rb'), 'sha256').hexdigest(),
                         'executable': bool(p.stat().st_mode & stat.S_IXUSR)}
    elif p.is_dir():
        manifest[rel] = {'type': 'directory'}
(root / 'RELEASE_MANIFEST.json').write_text(json.dumps(manifest, sort_keys=True) + '\n')
print('Manifesto de release completo; módulos nativos:', len(native))
PY
[[ "$(git -C "$ROOT" rev-parse HEAD)" == "$COMMIT" && -z "$(git -C "$ROOT" status --porcelain --untracked-files=all)" ]] || fail "O repositório mudou durante a validação; artefacto não publicado"
# Hardlinks materializados em ficheiros: tar não depende do store pnpm. Symlinks relativos preservados.
tar --sort=name --hard-dereference --owner=0 --group=0 --numeric-owner -czf "$WORK/$NAME.tar.gz" -C "$RUNTIME" .
# Usar o mesmo extrator/verificador do deploy para provar o round-trip do próprio artefacto.
mkdir "$WORK/roundtrip"
RELEASE_EXTRACT_ONLY=true bash "$RUNTIME/ops/deploy-release.sh" "$WORK/$NAME.tar.gz" "$(sha256sum "$WORK/$NAME.tar.gz" | cut -d ' ' -f1)" "$WORK/roundtrip"
# Apagar build/store antes do arranque: impossível resolver por um node_modules externo.
cp "$RUNTIME/RELEASE" "$WORK/RELEASE.json"
rm -rf "$WORK/source" "$WORK/store" "$WORK/runtime"
(cd "$WORK/roundtrip" && node -e 'require("mysql2/promise"); require("bcryptjs"); require("dotenv"); require("sharp")')
bash "$WORK/roundtrip/ops/tests/production-start-smoke.sh" "$WORK/roundtrip"
[[ "$(git -C "$ROOT" rev-parse HEAD)" == "$COMMIT" && -z "$(git -C "$ROOT" status --porcelain --untracked-files=all)" ]] || fail "O commit/workspace mudou durante o smoke; artefacto não publicado"
mv "$WORK/$NAME.tar.gz" "$OUT/$NAME.tar.gz"
(cd "$OUT" && sha256sum "$NAME.tar.gz" > "$NAME.tar.gz.sha256")
cp "$WORK/RELEASE.json" "$OUT/$NAME.RELEASE.json"
echo "Release aprovada: $OUT/$NAME.tar.gz"
echo "Checksum: $OUT/$NAME.tar.gz.sha256; prova de validação: $LOG"
