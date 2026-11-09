#!/usr/bin/env bash
set -Eeuo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
python3 - "$ROOT" <<'PY'
import hashlib, io, json, os, pathlib, shutil, stat, subprocess, sys, tarfile, tempfile
root = pathlib.Path(sys.argv[1])
with tempfile.TemporaryDirectory(prefix='north-start-release-drill-') as temp:
    work = pathlib.Path(temp)
    bin = work / 'bin'; bin.mkdir()
    def executable(path, content):
        path.parent.mkdir(parents=True, exist_ok=True); path.write_text(content); path.chmod(0o750)
    executable(bin / 'pm2', '''#!/usr/bin/env bash
printf '%s | %s | %s | %s\n' "$*" "${APP_CURRENT_PATH:-}" "${APP_PM2_NAME:-}" "${PM2_HOME:-}" >> "$MOCK_LOG"
if [[ "$1" == startOrReload && "${APP_CURRENT_PATH:-}" == *"${MOCK_PM2_FAIL:-NO_FAIL}" ]]; then exit 1; fi
exit 0
''')
    executable(bin / 'curl', '''#!/usr/bin/env bash
printf 'curl %s\n' "$*" >> "$MOCK_LOG"
if [[ "$(readlink -f "$APP_ROOT/current")" == *"${MOCK_HEALTH_FAIL:-NO_FAIL}" ]]; then exit 22; fi
exit 0
''')
    # Se runtime tentar usar Git/pnpm ou backup, falha e fica provado no log.
    for tool in ('git', 'pnpm', 'mysqldump', 'mariadb-dump'):
        executable(bin / tool, '#!/usr/bin/env bash\necho "FORBIDDEN runtime $0 $*" >> "$MOCK_LOG"\nexit 99\n')
    base = dict(os.environ, PATH=str(bin) + ':' + os.environ['PATH'], HEALTH_ATTEMPTS='1',
                HEALTH_INTERVAL_SECONDS='0', MOCK_LOG=str(work / 'commands.log'),
                APP_PM2_NAME='pga', PM2_HOME=str(work / 'pm2-home'), HTTPS_PROXY='http://proxy.invalid:3128')
    envfile = work / 'app.env'; envfile.write_text('NODE_ENV=production\n')
    base['APP_ENV_FILE'] = str(envfile)
    def fixture(commit):
        source = work / ('source-' + commit); source.mkdir()
        files = {'dist/index.js': 'console.log("fixture");\n', 'dist/public/index.html': '<html>North Start</html>\n',
                 'package.json': '{"name":"fixture","version":"1.0.0","dependencies":{"demo":"1.0.0"}}\n',
                 'pnpm-lock.yaml': 'lockfileVersion: 9\n', 'ecosystem.config.cjs': 'module.exports={apps:[]};\n',
                 'handover/database-fresh-start/validate-baseline.mjs': '// test fixture only\n',
                 'NATIVE_MODULES.txt': '\n',
                 'node_modules/.pnpm/demo@1.0.0/node_modules/demo/index.js': 'module.exports=42;\n'}
        for name, content in files.items():
            p = source / name; p.parent.mkdir(parents=True, exist_ok=True); p.write_text(content)
        for name in ('deploy-release.sh', 'rollback-to-previous.sh', 'node-readiness-check.sh'):
            p = source / 'ops' / name; p.parent.mkdir(exist_ok=True); shutil.copy(root / 'ops' / name, p); p.chmod(0o750)
        (source / 'node_modules/demo').symlink_to('.pnpm/demo@1.0.0/node_modules/demo')
        # Um arquivo pnpm tem hardlinks no FS; tar entregue materializa os bytes.
        os.link(source / 'node_modules/.pnpm/demo@1.0.0/node_modules/demo/index.js', source / 'node_modules/.pnpm/demo@1.0.0/node_modules/demo/copy.js')
        release = {'format': 1, 'application': 'North Start', 'infrastructure': 'pga', 'commit': commit,
                   'platform': 'linux', 'arch': 'x64', 'node': 'v22.23.4', 'source_archive_sha256': 'a' * 64,
                   'validation': {'status': 'passed', 'commit': commit, 'source_archive_sha256': 'a' * 64,
                                  'commands': ['pnpm install --frozen-lockfile', 'pnpm check', 'pnpm test', 'pnpm build']}}
        (source / 'RELEASE').write_text(json.dumps(release) + '\n')
        manifest = {}
        for p in sorted(source.rglob('*')):
            name = str(p.relative_to(source))
            if p.is_symlink(): manifest[name] = {'type': 'symlink', 'target': os.readlink(p)}
            elif p.is_file(): manifest[name] = {'type': 'file', 'sha256': hashlib.sha256(p.read_bytes()).hexdigest(), 'executable': bool(p.stat().st_mode & stat.S_IXUSR)}
            elif p.is_dir(): manifest[name] = {'type': 'directory'}
        (source / 'RELEASE_MANIFEST.json').write_text(json.dumps(manifest) + '\n')
        archive = work / (commit + '.tar.gz')
        subprocess.run(['tar', '--hard-dereference', '-czf', str(archive), '-C', str(source), '.'], check=True)
        digest = hashlib.sha256(archive.read_bytes()).hexdigest()
        checksum = pathlib.Path(str(archive) + '.sha256'); checksum.write_text(digest + '  ' + archive.name + '\n')
        return archive, digest, source
    count = 0
    def checked(label, condition):
        global count
        if not condition: raise AssertionError(label)
        count += 1; print('PASS:', label, flush=True)
    def run(script, args=(), env=None):
        return subprocess.run(['bash', str(root / 'ops' / script), *map(str, args)], env=env or base,
                              text=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    def extract(archive, checksum=None):
        destination = pathlib.Path(tempfile.mkdtemp(dir=work, prefix='extract-'))
        env = dict(base, RELEASE_EXTRACT_ONLY='true')
        digest = checksum or hashlib.sha256(archive.read_bytes()).hexdigest()
        return run('deploy-release.sh', [archive, digest, destination], env), destination
    good, digest, source = fixture('1' * 40)
    result, dest = extract(good)
    if result.returncode: print(result.stdout, result.stderr)
    checked('tar completo, symlink pnpm interno e hardlinks materializados aceites', result.returncode == 0 and (dest / 'node_modules/demo/index.js').read_text().startswith('module.exports'))
    checked('symlink pnpm preservado e ficheiros sem setuid', (dest / 'node_modules/demo').is_symlink() and (dest / 'ops/deploy-release.sh').stat().st_mode & 0o777 == 0o750)
    result, _ = extract(good, '0' * 64)
    checked('SHA-256 errado rejeitado antes da extração', result.returncode != 0 and 'SHA-256 incorreto' in result.stderr)
    badsha = work / 'bad.sha256'; badsha.write_text(digest + '  wrong-name.tar.gz\n')
    result, _ = extract(good, str(badsha))
    checked('nome checksum diferente rejeitado', result.returncode != 0)
    # Casos adversariais todos antes de ativar current/processos.
    def evil(name, member_name, kind='file', target=None, second=None):
        archive = work / (name + '.tar.gz')
        with tarfile.open(archive, 'w:gz') as t:
            m = tarfile.TarInfo(member_name)
            if kind == 'symlink': m.type = tarfile.SYMTYPE; m.linkname = target; t.addfile(m)
            elif kind == 'hardlink': m.type = tarfile.LNKTYPE; m.linkname = target; t.addfile(m)
            elif kind == 'fifo': m.type = tarfile.FIFOTYPE; t.addfile(m)
            else: m.size = 1; t.addfile(m, io.BytesIO(b'x'))
            if second:
                n = tarfile.TarInfo(second); n.size = 1; t.addfile(n, io.BytesIO(b'y'))
        return archive
    attacks = [
        ('path traversal', evil('traversal', '../escaped')),
        ('caminho absoluto', evil('absolute', '/tmp/north-start-escaped')),
        ('symlink externo', evil('external', 'node_modules/demo', 'symlink', '../../../escaped')),
        ('symlink absoluto', evil('absolute-link', 'node_modules/demo', 'symlink', '/tmp/escaped')),
        ('extração através de symlink interno', evil('internal-parent', 'node_modules/demo', 'symlink', '.pnpm/demo', 'node_modules/demo/index.js')),
        ('hardlink rejeitado', evil('hardlink', 'node_modules/demo', 'hardlink', '../escaped')),
        ('FIFO rejeitado', evil('fifo', 'node_modules/pipe', 'fifo')),
        ('entrada duplicada', evil('duplicate', 'dist/index.js', second='dist/index.js')),
        ('segredo .env rejeitado', evil('env', 'ops/.env')),
        ('documentação privada rejeitada', evil('private', 'docs/PRIVATE.md')),
        ('ciclo symlink rejeitado', evil('cycle', 'node_modules/demo', 'symlink', 'demo')),
        ('symlink quebrado rejeitado', evil('broken', 'node_modules/demo', 'symlink', 'missing')),
    ]
    for label, archive in attacks:
        result, _ = extract(archive); checked(label, result.returncode != 0)
    result, _ = extract(good, envfile.read_text() if False else None)
    # Manifesto alterado: arquivo tem SHA correto mas os bytes não correspondem ao manifesto.
    (source / 'dist/index.js').write_text('tampered\n')
    altered = work / 'altered.tar.gz'
    subprocess.run(['tar', '--hard-dereference', '-czf', str(altered), '-C', str(source), '.'], check=True)
    result, _ = extract(altered)
    checked('manifesto adulterado rejeitado mesmo com SHA do tar atualizado', result.returncode != 0 and 'manifesto' in result.stderr)
    app = work / 'app'; app.mkdir(); env = dict(base, APP_ROOT=str(app))
    result = run('deploy-release.sh', [good], env)
    if result.returncode: print(result.stdout, result.stderr)
    checked('primeira instalação offline sem backup BD', result.returncode == 0 and (app / 'current').resolve().name == '1' * 40)
    checked('arquivo entrada preservado e release read-only', good.exists() and (app / 'current/dist/index.js').stat().st_mode & 0o222 == 0)
    result = run('deploy-release.sh', [good], env)
    checked('mesmo commit imutável não sobrescrito', result.returncode != 0 and 'imutável' in result.stderr)
    second, _, _ = fixture('2' * 40)
    result = run('deploy-release.sh', [second], env)
    checked('segunda release atómica regista previous após ready', result.returncode == 0 and (app / 'current').resolve().name == '2' * 40 and pathlib.Path((app / 'previous-stable-release').read_text().strip()).name == '1' * 40)
    result = run('rollback-to-previous.sh', env=env)
    checked('rollback manual aprovado e pointers invertidos', result.returncode == 0 and (app / 'current').resolve().name == '1' * 40 and pathlib.Path((app / 'previous-stable-release').read_text().strip()).name == '2' * 40)
    fail_health, _, _ = fixture('3' * 40)
    result = run('deploy-release.sh', [fail_health], dict(env, MOCK_HEALTH_FAIL='3' * 40))
    checked('ready falha causa rollback automático com exit não zero', result.returncode != 0 and (app / 'current').resolve().name == '1' * 40 and 'Rollback automático aprovado' in result.stderr)
    fail_pm2, _, _ = fixture('4' * 40)
    result = run('deploy-release.sh', [fail_pm2], dict(env, MOCK_PM2_FAIL='4' * 40))
    checked('reload PM2 falha causa rollback automático', result.returncode != 0 and (app / 'current').resolve().name == '1' * 40 and 'Rollback automático aprovado' in result.stderr)
    result = run('rollback-to-previous.sh', env=dict(env, MOCK_HEALTH_FAIL='2' * 40))
    checked('rollback manual não ready restaura original', result.returncode != 0 and (app / 'current').resolve().name == '1' * 40 and 'original recuperada' in result.stderr)
    (app / 'previous-stable-release').write_text(str(work) + '\n')
    result = run('rollback-to-previous.sh', env=env)
    checked('rollback fora de releases rejeitado', result.returncode != 0 and (app / 'current').resolve().name == '1' * 40)
    empty_app = work / 'empty-app'; empty_app.mkdir()
    result = run('deploy-release.sh', [fail_pm2], dict(env, APP_ROOT=str(empty_app), MOCK_PM2_FAIL='4' * 40))
    checked('primeira instalação falhada remove current e PM2 mock', result.returncode != 0 and not (empty_app / 'current').is_symlink() and 'current removido' in result.stderr)
    result = run('node-readiness-check.sh', ['https://health.invalid/api/health/ready'], env)
    checked('health externo/VIP proibido', result.returncode != 0)
    # Lock concorrente não altera current.
    import fcntl
    with (app / '.release.lock').open('w') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        result = run('deploy-release.sh', [second], env)
        checked('lock recusa deploy concorrente', result.returncode != 0 and 'já em curso' in result.stderr)
    commands = (work / 'commands.log').read_text()
    checked('deploy/rollback não invocam Git/pnpm/dumps', 'FORBIDDEN' not in commands)
    checked('health explicitamente ignora proxy e usa loopback', '--noproxy *' in commands and 'http://127.0.0.1:3000/api/health/ready' in commands)
    checked('PM2 recebe nome pga e caminho real de release', ' | pga | ' in commands and str(app / 'releases' / ('2' * 40)) in commands)
    # Build guards apenas: nunca fazer install/check/test/build durante estes drills.
    real_env = dict(os.environ, SKIP_VALIDATION='true')
    result = run('build-release.sh', [work / 'out'], real_env)
    checked('SKIP_VALIDATION não falsifica validação', result.returncode != 0 and 'SKIP_VALIDATION não é permitido' in result.stderr)
    real_env['SKIP_VALIDATION'] = 'false'
    # The isolated full build uses git archive, intentionally without .git.
    # Use a tiny, deliberately dirty Git fixture rather than the host's tree.
    dirty = work / 'dirty-git-fixture'; (dirty / 'ops').mkdir(parents=True)
    shutil.copy(root / 'ops/build-release.sh', dirty / 'ops/build-release.sh')
    subprocess.run(['git', 'init', '-q', str(dirty)], env=real_env, check=True, capture_output=True)
    result = subprocess.run(['bash', str(dirty / 'ops/build-release.sh'), str(work / 'out')], env=real_env, capture_output=True, text=True)
    checked('workspace de desenvolvimento não limpo rejeitado sem build', result.returncode != 0 and 'Commit não limpo' in result.stderr and not (work / 'out').exists())
    # Testar o runner de arranque com servidor real sintético, sem build global.
    smoke = work / 'smoke-fixture'; (smoke / 'dist').mkdir(parents=True); (smoke / 'node_modules').mkdir()
    executable(smoke / 'dist/index.js', '''const http = require('node:http');
const server = http.createServer((req, res) => {
 if (req.url === '/api/health/live') { res.setHeader('Content-Type','application/json'); res.end('{"status":"ok"}'); }
 else if (req.url === '/api/health/ready') { res.writeHead(503, {'Content-Type':'application/json'}); res.end('{"status":"not_ready"}'); }
 else if (req.url.startsWith('/api/')) { res.writeHead(404, {'Content-Type':'application/json'}); res.end('{"error":"not found"}'); }
 else { res.setHeader('Content-Type','text/html'); res.end('<html>synthetic fixture</html>'); }
}); server.listen(Number(process.env.PORT),'127.0.0.1');
''')
    result = subprocess.run(['bash', str(root / 'ops/tests/production-start-smoke.sh'), str(smoke)], env=real_env, capture_output=True, text=True)
    checked('runner smoke arranca processo real e verifica live/SPA/deep-link/404/readiness', result.returncode == 0)
    (smoke / 'dist/index.js').write_text('require("missing-production-dependency-for-drill");\n')
    result = subprocess.run(['bash', str(root / 'ops/tests/production-start-smoke.sh'), str(smoke)], env=real_env, capture_output=True, text=True)
    checked('runner smoke falha quando dependência de produção não resolve', result.returncode != 0 and 'missing-production-dependency-for-drill' in result.stderr)
    (smoke / 'dist/index.js').write_text('import "vite";\n')
    result = subprocess.run(['bash', str(root / 'ops/tests/production-start-smoke.sh'), str(smoke)], env=real_env, capture_output=True, text=True)
    checked('runner smoke recusa bundle que ainda importe Vite', result.returncode != 0)
    print('COMANDOS MOCK (sem dados/config reais):\n' + commands)
    # Releases read-only: conceder remoção só aos diretórios temporários do drill.
    for p in work.rglob('*'):
        if p.is_dir() and not p.is_symlink(): p.chmod(0o750)
    print(f'RESULTADO: {count} verificações focadas aprovadas.', flush=True)
PY
