#!/usr/bin/env bash
set -Eeuo pipefail
umask 027
# Biblioteca partilhada do deploy: mantém o mesmo lock, caminhos e regras de health.
RELEASE_LIBRARY_ONLY=true source "$(dirname "${BASH_SOURCE[0]}")/deploy-release.sh"
release_configure
[[ -L "$CURRENT_LINK" && -r "$APP_ROOT/previous-stable-release" ]] || { release_fail "current/release anterior inexistente"; exit 1; }
CURRENT_RELEASE="$(readlink -f "$CURRENT_LINK")"
PREVIOUS_RELEASE="$(cat "$APP_ROOT/previous-stable-release")"
release_valid_installed "$CURRENT_RELEASE" || { release_fail "current inválido"; exit 1; }
release_valid_installed "$PREVIOUS_RELEASE" || { release_fail "release anterior inválida/fora do diretório autorizado"; exit 1; }
[[ "$CURRENT_RELEASE" != "$PREVIOUS_RELEASE" ]] || { release_fail "release anterior igual à atual"; exit 1; }
SWITCHED=0
finish_rollback() {
  local rc=$?
  trap - EXIT INT TERM
  if [[ "$SWITCHED" == 1 && "$rc" != 0 ]]; then
    echo "Rollback falhou; restaurar current original" >&2
    if release_switch "$CURRENT_RELEASE" && release_reload "$CURRENT_RELEASE" && release_health "$CURRENT_RELEASE" && pm2 save; then
      echo "Release original recuperada" >&2
    else echo "CRÍTICO: recuperação não ready; retirar nó do balanceador e intervenção IT" >&2; fi
  fi
  exit "$rc"
}
trap finish_rollback EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
SWITCHED=1
release_switch "$PREVIOUS_RELEASE"
release_reload "$PREVIOUS_RELEASE"
release_health "$PREVIOUS_RELEASE"
pm2 save
release_record last-stable-release "$PREVIOUS_RELEASE"
release_record previous-stable-release "$CURRENT_RELEASE"
SWITCHED=0
echo "Rollback aprovado: $PREVIOUS_RELEASE"
# Apenas código: não desfaz baseline/migrações nem restaura BD/NFS.
