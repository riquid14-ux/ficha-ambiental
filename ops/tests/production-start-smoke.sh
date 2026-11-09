#!/usr/bin/env bash
# Smoke de imports/HTTP de produção: sem segredos, DB, SMTP ou destinos externos.
set -Eeuo pipefail
[[ $# == 1 ]] || { echo "Uso: production-start-smoke.sh <release-extraída>" >&2; exit 2; }
python3 - "$1" <<'PY'
import json, os, pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.error, urllib.request
root = pathlib.Path(sys.argv[1]).resolve()
if not (root / 'dist/index.js').is_file() or not (root / 'node_modules').is_dir():
    raise SystemExit('Smoke: dist/node_modules em falta')
import re
bundle = (root / 'dist/index.js').read_text()
if re.search(r'''(?:from\s*|import\s*(?:\(|\s)|require\s*\()\s*["'](?:vite(?:/|["'])|vite-plugin-|@vitejs/|@builder.io/vite)''', bundle):
    raise SystemExit('Smoke: bundle produção ainda importa Vite/plugins dev')
node = shutil.which('node')
with tempfile.TemporaryDirectory(prefix='north-start-production-smoke-') as temp:
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0)); port = sock.getsockname()[1]
    # Allowlist completa: não herdar ambiente de dev/IT, .env, NODE_PATH ou NODE_OPTIONS.
    env = {'PATH': os.environ['PATH'], 'HOME': temp, 'TMPDIR': temp, 'LANG': 'C.UTF-8',
           'NODE_ENV': 'production', 'STAND_RUNTIME_MODE': 'managed', 'PORT': str(port),
           'APP_BASE_URL': f'http://127.0.0.1:{port}', 'JWT_SECRET': 'synthetic-release-smoke-not-a-real-secret-0000',
           'STORAGE_PROVIDER': 'filesystem', 'STORAGE_ROOT': temp, 'ENABLE_EXTERNAL_OAUTH': 'false',
           'LLM_PROVIDER': 'disabled', 'NO_PROXY': '*', 'no_proxy': '*'}
    logpath = pathlib.Path(temp) / 'startup.log'
    with logpath.open('w+') as log:
        process = subprocess.Popen([node, 'dist/index.js'], cwd=root, env=env, stdout=log, stderr=subprocess.STDOUT)
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        try:
            deadline = time.monotonic() + 25
            live = False
            while time.monotonic() < deadline and process.poll() is None:
                try:
                    with opener.open(f'http://127.0.0.1:{port}/api/health/live', timeout=1) as response:
                        live = response.status == 200 and json.load(response).get('status') == 'ok'
                    if live: break
                except (urllib.error.URLError, OSError, ValueError): pass
                time.sleep(0.2)
            if not live or process.poll() is not None:
                log.flush(); log.seek(0)
                raise RuntimeError('O bundle produção não abriu /api/health/live.\n' + log.read()[-16000:])
            # Prova adicional: frontend servido pela release relocalizada, sem Vite.
            for route in ['/', '/leed']:
                with opener.open(f'http://127.0.0.1:{port}{route}', timeout=3) as response:
                    if response.status != 200 or b'<html' not in response.read().lower():
                        raise RuntimeError('Frontend/deep-link SPA não servido: ' + route)
            try:
                response = opener.open(f'http://127.0.0.1:{port}/api/nonexistent-release-smoke', timeout=3)
            except urllib.error.HTTPError as error:
                response = error
            with response:
                if response.code != 404 or 'application/json' not in response.headers.get('Content-Type', ''):
                    raise RuntimeError('API inexistente deve ser 404 JSON, não HTML da SPA')
            # Sem DATABASE_URL este smoke tem de dizer not_ready, nunca fingir validação da BD.
            try:
                response = opener.open(f'http://127.0.0.1:{port}/api/health/ready', timeout=3)
            except urllib.error.HTTPError as error:
                response = error
            with response:
                readiness = json.load(response)
                if response.code != 503 or readiness.get('status') != 'not_ready':
                    raise RuntimeError('Smoke sem DB deve devolver 503/not_ready; não é drill de DB real')
            time.sleep(1)
            if process.poll() is not None: raise RuntimeError('O bundle morreu depois de servir HTTP')
            print('Smoke bundle produção extraído: processo real + live 200 + frontend/deep-link /leed 200 + API desconhecida 404 JSON; sem Vite. Ready 503 esperado sem BD. Apenas depsprod, ambiente sintético sem destinos externos.')
        finally:
            if process.poll() is None:
                process.terminate()
                try: process.wait(timeout=5)
                except subprocess.TimeoutExpired: process.kill(); process.wait(timeout=5)
PY
