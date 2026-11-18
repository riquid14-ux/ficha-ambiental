#!/usr/bin/env bash
# Pacote de fonte/documentação versionada, sem ambiente real nem dados Dev.
set -Eeuo pipefail
umask 077
ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT"
COMMIT="$(git rev-parse HEAD)"
SHORT="$(git rev-parse --short=12 HEAD)"
NAME="NORTH_START_IMPLEMENTACAO_IT_${SHORT}"
OUTPUT="${1:-$ROOT/../${NAME}.zip}"
OUTPUT="$(realpath -m "$OUTPUT")"
RELEASE_TAR="${2:-}"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
P="$WORK/$NAME"
[[ -z "$(git status --porcelain)" ]] || { echo 'Criar pacote apenas de commit limpo.' >&2; exit 2; }
node handover/database-fresh-start/validate-baseline.mjs
if git ls-files | grep -E '(^|/)(\.env($|\.)|.*\.(pem|key|p12|pfx|sql\.gz|dump|bak)$|uploads?/|downloads?/)' >/dev/null; then
  echo 'Ficheiro potencialmente sensível versionado; rever antes de entregar.' >&2; exit 3
fi
mkdir -p "$P"/{00_LEIA_PRIMEIRO,01_CODIGO_FONTE_COMPLETO,02_FASE_1_INFRAESTRUTURA,03_BASE_DE_DADOS_FRESH_START,04_FASE_2_OPERACAO_BMS,05_DOCUMENTACAO_FUNCIONAL,06_GOVERNANCA_E_VALIDACAO,07_RELEASE_OFFLINE}
archive() { local dest="$1"; shift; mkdir -p "$dest"; git archive --format=tar "$COMMIT" -- "$@" | tar -xf - -C "$dest"; }
export_file() { local source="$1" dest="$2"; mkdir -p "$(dirname "$dest")"; git show "$COMMIT:$source" > "$dest"; }
# Todo o código é canónico nesta pasta. Modelos DOCX são recursos da aplicação.
archive "$P/01_CODIGO_FONTE_COMPLETO/NORTH_START" \
  client server shared drizzle scripts patches docs/templates ops handover \
  package.json pnpm-lock.yaml pnpm-workspace.yaml .pnpmfile.cjs tsconfig.json vite.config.ts vitest.config.ts drizzle.config.ts \
  ecosystem.config.cjs components.json .gitignore .prettierignore .prettierrc \
  README.md SECURITY.md CONTRIBUTING.md LICENSE
rm -rf "$P/01_CODIGO_FONTE_COMPLETO/NORTH_START/client/public/__manus__"
for file in docs/GUIA_PRATICO_FASE_1_START_CAMPUS.md docs/INTEGRACAO_BMS_FASE_2.md docs/RESPOSTA_IT_NORTH_START.md docs/DRILLS_NORTH_START_IT.md; do
  export_file "$file" "$P/01_CODIGO_FONTE_COMPLETO/NORTH_START/$file"
done
archive "$P/02_FASE_1_INFRAESTRUTURA/RECURSOS_DE_DEPLOY" ops ecosystem.config.cjs
export_file docs/GUIA_PRATICO_FASE_1_START_CAMPUS.md "$P/00_LEIA_PRIMEIRO/GUIA_PRATICO_FASE_1_START_CAMPUS.md"
export_file docs/GUIA_IMPLEMENTACAO_IT_START_CAMPUS.docx "$P/00_LEIA_PRIMEIRO/GUIA_IMPLEMENTACAO_IT_START_CAMPUS.docx"
export_file docs/RESPOSTA_IT_NORTH_START.md "$P/00_LEIA_PRIMEIRO/RESPOSTA_IT_NORTH_START.md"
export_file docs/RESPOSTA_IT_NORTH_START.docx "$P/00_LEIA_PRIMEIRO/RESPOSTA_IT_NORTH_START.docx"
export_file handover/RELEASE_OFFLINE.md "$P/07_RELEASE_OFFLINE/RELEASE_OFFLINE.md"
git archive --format=tar "$COMMIT:handover/database-fresh-start" | tar -xf - -C "$P/03_BASE_DE_DADOS_FRESH_START"
export_file docs/INTEGRACAO_BMS_FASE_2.md "$P/04_FASE_2_OPERACAO_BMS/INTEGRACAO_BMS_FASE_2.md"
archive "$P/04_FASE_2_OPERACAO_BMS/CODIGO_FASE_2" server/bms-ingest.ts server/bms-ingest.test.ts server/operation-media.ts client/src/pages/Operation.tsx client/src/pages/OperationSettingsAdmin.tsx
for file in docs/IMPLEMENTACAO_RDCD_MENSAL.md docs/IMPLEMENTACAO_FISCALIZACAO_MENSAL.md docs/FICHA_SEMANAL_E_DCAPE_SEPARACAO_2026-10-07.md docs/PEDIDOS_ACESSO_EMAIL_2026_11_09.md; do
  export_file "$file" "$P/05_DOCUMENTACAO_FUNCIONAL/$(basename "$file")"
done
export_file docs/DRILLS_NORTH_START_IT.md "$P/06_GOVERNANCA_E_VALIDACAO/DRILLS_NORTH_START_IT.md"
archive "$P/06_GOVERNANCA_E_VALIDACAO" SECURITY.md CONTRIBUTING.md LICENSE
# Workflows de GitHub são referência futura, não componente ativo da Fase 1.
archive "$P/06_GOVERNANCA_E_VALIDACAO/FUTURO_NAO_ATIVAR" .github
cat > "$P/06_GOVERNANCA_E_VALIDACAO/FUTURO_NAO_ATIVAR/LEIA_PRIMEIRO.md" <<'EOF'
Os servidores PGA não usam GitHub para deploy ou incidentes. Não ativar production-deploy.yml nem incident-triage.yml nesta Fase 1. A triagem externa por IA não é necessária à deteção, alertas e recuperação locais e depende de autorização futura de Segurança/DPO.
EOF
cat > "$P/04_FASE_2_OPERACAO_BMS/LEIA_PRIMEIRO.md" <<'EOF'
A Fase 2 não é requisito do go-live da Fase 1. O gateway OT inicia envio HTTPS assinado; North Start não abre ligações ao BMS nem envia comandos ao edifício. Os módulos completos permanecem na fonte canónica da pasta 01.
EOF
cat > "$P/00_LEIA_PRIMEIRO/COMECE_AQUI.md" <<EOF
# North Start — passagem para IT

Commit: $COMMIT
Nome público definitivo: North Start. Infraestrutura: PGA/pga, /opt/pga, /etc/pga.
Domínio público: https://northstart.startcampus.pt. O domínio pga.startcampus.pt permanece apenas para redirecionamento 301 durante a transição.

1. Ler RESPOSTA_IT_NORTH_START e os resultados/limites dos drills na pasta 06.
2. Usar o guia Fase 1 atualizado: NFS, MariaDB10.11, fallback Valkey, Squid e Postfix STARTTLS.
3. Base vazia: usar apenas a pasta 03; não executar o histórico Drizzle da pasta 01.
4. Instalar o tarball da pasta 07 pelo procedimento de release offline; sem Git ou Internet nos nós.
5. Configurar segredos apenas em /etc/pga e no cofre; o pacote não contém dados Dev.
6. Verificar/importar os 40 assets deliberadamente públicos da pasta 08 para a share NFS.
7. Executar o aceite no ambiente real e só depois analisar a Fase 2.

As avaliações anteriores sobre S3 e acesso externo ao GitHub não se aplicam à arquitetura agora fechada pelo IT. O arquivo completo fonte está em 01_CODIGO_FONTE_COMPLETO/NORTH_START.
EOF
if [[ -n "$RELEASE_TAR" ]]; then
  RELEASE_TAR="$(realpath "$RELEASE_TAR")"
  [[ -f "$RELEASE_TAR" && -f "$RELEASE_TAR.sha256" ]] || { echo 'Release ou checksum ausente.' >&2; exit 4; }
  # O sidecar deve conter o nome relativo do tar, como fornecido pelo builder.
  (cd "$(dirname "$RELEASE_TAR")" && sha256sum -c "$(basename "$RELEASE_TAR").sha256")
  cp "$RELEASE_TAR" "$RELEASE_TAR.sha256" "$P/07_RELEASE_OFFLINE/"
fi
if [[ -n "${IT_EVIDENCE_DIR:-}" ]]; then
  [[ -d "$IT_EVIDENCE_DIR" ]] || { echo 'Diretório de provas ausente.' >&2; exit 5; }
  mkdir -p "$P/06_GOVERNANCA_E_VALIDACAO/PROVAS_DE_LABORATORIO"
  # O pai prepara uma seleção sanitizada, sem logs da infraestrutura real.
  cp -a "$IT_EVIDENCE_DIR/." "$P/06_GOVERNANCA_E_VALIDACAO/PROVAS_DE_LABORATORIO/"
fi
if [[ -n "${IT_PUBLIC_ASSETS_DIR:-}" ]]; then
  [[ -f "$IT_PUBLIC_ASSETS_DIR/MANIFEST_PUBLIC_ASSETS.json" && -f "$IT_PUBLIC_ASSETS_DIR/SHA256SUMS.txt" ]] || { echo 'Assets públicos sem manifesto/checksums.' >&2; exit 6; }
  (cd "$IT_PUBLIC_ASSETS_DIR" && sha256sum -c SHA256SUMS.txt >/dev/null)
  mkdir -p "$P/08_ASSETS_PUBLICOS"
  cp -a "$IT_PUBLIC_ASSETS_DIR/." "$P/08_ASSETS_PUBLICOS/"
fi
(cd "$P" && find . -type f ! -name SHA256SUMS.txt -print0 | sort -z | xargs -0 sha256sum > SHA256SUMS.txt)
mkdir -p "$(dirname "$OUTPUT")"
(cd "$WORK" && zip -qr "$OUTPUT" "$NAME")
unzip -tq "$OUTPUT" >/dev/null
(cd "$(dirname "$OUTPUT")" && sha256sum "$(basename "$OUTPUT")" > "$(basename "$OUTPUT").sha256")
printf 'ZIP: %s\nSHA256: %s\nCommit: %s\n' "$OUTPUT" "$OUTPUT.sha256" "$COMMIT"
