import { afterEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const projectRoot = path.resolve(import.meta.dirname, "..");
const temporaryRoots: string[] = [];
const configurableNames = [
  "APP_USER", "APP_ROOT", "APP_ENV_DIR", "APP_ENV_FILE", "APP_CURRENT_PATH", "PM2_HOME",
  "WATCHDOG_STATE_DIR", "WATCHDOG_STATE_FILE", "INCIDENT_ROOT", "BACKUP_ROOT", "BACKUP_ENABLED",
  "WATCHDOG_APP_NAME", "WATCHDOG_AUTO_ROLLBACK", "WATCHDOG_ONCE", "BACKUP_SCRIPT", "INCIDENT_NOTIFIER",
  "ROLLBACK_SCRIPT", "WATCHDOG_POLL_SECONDS", "WATCHDOG_WINDOW_SECONDS", "WATCHDOG_RESTART_THRESHOLD",
  "WATCHDOG_COOLDOWN_SECONDS", "DATABASE_URL", "SMTP_HOST", "SMTP_USER", "SMTP_PASS",
  "SMTP_FROM", "INCIDENT_EMAIL_RECIPIENTS", "GITHUB_INCIDENT_TOKEN", "GITHUB_INCIDENT_REPOSITORY",
];
function cleanEnvironment(extra: Record<string, string> = {}) {
  const env = { ...process.env };
  for (const name of configurableNames) delete env[name];
  return { ...env, ...extra };
}
function temporaryDirectory() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "north-start-watchdog-test-"));
  temporaryRoots.push(root);
  return root;
}
function executable(target: string, content: string) {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content, { mode: 0o700 });
}
function render(extra: Record<string, string> = {}) {
  return spawnSync("bash", [path.join(projectRoot, "ops/install-watchdog.sh"), "--render-only"], {
    cwd: os.tmpdir(), encoding: "utf8", env: cleanEnvironment(extra), timeout: 10000,
  });
}
function ecosystem(extra: Record<string, string> = {}) {
  return spawnSync(process.execPath, ["-e", `console.log(JSON.stringify(require(${JSON.stringify(path.join(projectRoot, "ecosystem.config.cjs"))}).apps[0]))`], {
    cwd: os.tmpdir(), encoding: "utf8", env: cleanEnvironment(extra), timeout: 10000,
  });
}
function drill(options: { backupEnabled?: string; backupFails?: boolean; missing?: boolean; autoRollback?: boolean; restarts?: number; appName?: string } = {}) {
  const root = temporaryDirectory();
  const appRoot = path.join(root, "app");
  const ops = path.join(appRoot, "current", "ops");
  const bin = path.join(root, "bin");
  const stateDir = path.join(root, "watchdog");
  const backupRoot = path.join(root, "backup-must-not-exist");
  const backupMarker = path.join(root, "backup-called");
  const rollbackMarker = path.join(root, "rollback-called");
  const notificationMarker = path.join(root, "notification.json");
  const pm2Marker = path.join(root, "pm2-calls.log");
  const appName = options.appName || "pga";
  const processes = options.missing ? [] : [{ name: "different-app", pm2_env: { restart_time: 99, status: "errored" } },
    { name: appName, pm2_env: { restart_time: options.restarts ?? 3, status: "online" } }];
  executable(path.join(bin, "pm2"), `#!/usr/bin/env bash\nset -eu\nprintf '%s:%s:%s\\n' "$PM2_HOME" "$1" "\${2:-}" >> ${JSON.stringify(pm2Marker)}\ncase "$1" in\n jlist) printf '%s' '${JSON.stringify(processes)}';;\n describe) echo 'synthetic PM2 metadata';;\n logs) echo 'synthetic fatal error password=synthetic-secret';;\nesac\n`);
  executable(path.join(ops, "backup-database.sh"), `#!/usr/bin/env bash\nset -eu\necho "$BACKUP_ROOT" > ${JSON.stringify(backupMarker)}\n${options.backupFails ? "echo synthetic-backup-failure >&2; exit 1" : "echo /tmp/synthetic-backup.sql.gz"}\n`);
  executable(path.join(ops, "rollback-to-previous.sh"), `#!/usr/bin/env bash\nset -eu\nprintf '%s\\n' "$ROLLBACK_SKIP_BACKUP" "$APP_ROOT" "$APP_ENV_FILE" "$PM2_HOME" > ${JSON.stringify(rollbackMarker)}\necho synthetic-rollback-ok\n`);
  executable(path.join(ops, "notify-incident.mjs"), `import fs from 'node:fs'; fs.copyFileSync(process.argv[2], ${JSON.stringify(notificationMarker)}); console.log('synthetic notification captured locally');\n`);
  const env = cleanEnvironment({ PATH: `${bin}:${process.env.PATH}`, APP_ROOT: appRoot,
    APP_ENV_DIR: path.join(root, "etc"), PM2_HOME: path.join(root, "pm2"), WATCHDOG_STATE_DIR: stateDir,
    WATCHDOG_APP_NAME: appName, WATCHDOG_ONCE: "true", WATCHDOG_AUTO_ROLLBACK: String(options.autoRollback ?? true),
    BACKUP_ENABLED: options.backupEnabled ?? "false", BACKUP_ROOT: backupRoot });
  const run = () => spawnSync(process.execPath, [path.join(projectRoot, "ops/pm2-crash-watchdog.mjs")], {
    cwd: os.tmpdir(), encoding: "utf8", env, timeout: 10000,
  });
  return { root, appRoot, stateDir, backupRoot, backupMarker, rollbackMarker, notificationMarker, pm2Marker, run, env };
}

afterEach(() => {
  for (const root of temporaryRoots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});

describe("watchdog install template and PM2 configuration", () => {
  it("renders historical defaults from any working directory without privileges or writes", () => {
    const result = render();
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("User=plataforma");
    expect(result.stdout).toContain("WorkingDirectory=/opt/plataforma-ambiental/current");
    expect(result.stdout).toContain("EnvironmentFile=/etc/plataforma-ambiental/watchdog-paths.env");
    expect(result.stdout).toContain("ReadWritePaths=/var/lib/plataforma-watchdog /home/plataforma/.pm2 /opt/plataforma-ambiental /var/backups/plataforma-ambiental");
    expect(result.stdout).not.toMatch(/@[A-Z_]+@/);
    expect(result.stdout).not.toContain(".timer");
  });
  it("renders PGA paths and omits backup mount with BACKUP_ENABLED=false", () => {
    const result = render({ APP_USER: "pga", APP_ROOT: "/opt/pga", APP_ENV_DIR: "/etc/pga",
      PM2_HOME: "/var/lib/pga/.pm2", WATCHDOG_STATE_DIR: "/var/lib/pga/watchdog", WATCHDOG_APP_NAME: "pga",
      BACKUP_ENABLED: "false", BACKUP_ROOT: "/nonexistent/backups" });
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("User=pga\nGroup=pga");
    expect(result.stdout).toContain("ExecStart=/usr/bin/node /opt/pga/current/ops/pm2-crash-watchdog.mjs");
    expect(result.stdout).toContain("EnvironmentFile=/etc/pga/watchdog.env");
    expect(result.stdout).toContain("ReadWritePaths=/var/lib/pga/watchdog /var/lib/pga/.pm2 /opt/pga");
    expect(result.stdout).not.toContain("/nonexistent/backups");
  });
  it("includes custom backup path only when backup is enabled", () => {
    const result = render({ BACKUP_ENABLED: "true", BACKUP_ROOT: "/srv/technical-backups" });
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("/srv/technical-backups");
  });
  it.skipIf(spawnSync("sudo", ["-n", "true"]).status !== 0)("installs only inside a fenced staging area, preserves existing env and never calls timers", () => {
    const root = temporaryDirectory();
    const bin = path.join(root, "bin");
    const envDir = path.join(root, "etc");
    const appRoot = path.join(root, "app");
    const stateDir = path.join(root, "watchdog");
    const pm2Home = path.join(root, "pm2");
    const backupRoot = path.join(root, "backup-must-not-exist");
    const service = path.join(root, "plataforma-watchdog.service");
    const calls = path.join(root, "systemctl-calls");
    const user = os.userInfo().username;
    fs.mkdirSync(envDir);
    const originalEnvMode = fs.statSync(envDir).mode & 0o777;
    fs.writeFileSync(path.join(envDir, "watchdog.env"), "# synthetic configuration to preserve\nWATCHDOG_STATE_FILE=/old/state.json\n");
    executable(path.join(bin, "install"), `#!/usr/bin/env bash\nset -eu\nargs=("$@")\ntarget="\${args[-1]}"\ncase "$target" in\n /etc/systemd/system/plataforma-watchdog.service) args[-1]=${JSON.stringify(service)} ;;\n ${root}/*) ;;\n *) echo 'staging fence: refusing destination' >&2; exit 88 ;;\nesac\nexec /usr/bin/install "\${args[@]}"\n`);
    executable(path.join(bin, "systemctl"), `#!/usr/bin/env bash\nset -eu\nprintf '%s\\n' "$*" >> ${JSON.stringify(calls)}\n`);
    const env = cleanEnvironment({ PATH: `${bin}:${process.env.PATH}`, APP_USER: user, APP_ROOT: appRoot,
      APP_ENV_DIR: envDir, PM2_HOME: pm2Home, WATCHDOG_STATE_DIR: stateDir,
      BACKUP_ENABLED: "false", BACKUP_ROOT: backupRoot, WATCHDOG_APP_NAME: "pga" });
    const assignments = configurableNames.filter(name => env[name] !== undefined).map(name => `${name}=${env[name]}`);
    assignments.push(`PATH=${env.PATH}`);
    try {
      const result = spawnSync("sudo", ["-n", "env", ...assignments, "bash", path.join(projectRoot, "ops/install-watchdog.sh")], {
        cwd: os.tmpdir(), encoding: "utf8", env, timeout: 10000,
      });
      expect(result.status, result.stderr).toBe(0);
      expect(fs.existsSync(backupRoot)).toBe(false);
      expect(fs.statSync(stateDir).mode & 0o777).toBe(0o700);
      expect(fs.statSync(pm2Home).mode & 0o777).toBe(0o700);
      expect(fs.statSync(envDir).mode & 0o777).toBe(originalEnvMode);
      expect(fs.readFileSync(path.join(envDir, "watchdog.env"), "utf8")).toContain("synthetic configuration to preserve");
      const managed = spawnSync("sudo", ["-n", "cat", path.join(envDir, "watchdog-paths.env")], { encoding: "utf8" });
      expect(managed.status).toBe(0);
      expect(managed.stdout).toContain(`WATCHDOG_STATE_FILE=${stateDir}/state.json`);
      expect(managed.stdout).toContain("BACKUP_ENABLED=false");
      expect(managed.stdout).toContain("WATCHDOG_APP_NAME=pga");
      expect(fs.statSync(path.join(envDir, "watchdog-paths.env")).mode & 0o777).toBe(0o600);
      const systemctlCalls = spawnSync("sudo", ["-n", "cat", calls], { encoding: "utf8" });
      expect(systemctlCalls.status).toBe(0);
      expect(systemctlCalls.stdout).toBe("daemon-reload\nenable plataforma-watchdog.service\n");
      const unit = fs.readFileSync(service, "utf8");
      expect(unit).toContain(`User=${user}`);
      expect(unit).not.toContain(backupRoot);
      expect(unit.indexOf(`EnvironmentFile=${envDir}/watchdog-paths.env`)).toBeGreaterThan(unit.indexOf(`EnvironmentFile=${envDir}/watchdog.env`));
    } finally {
      // Apenas a diretoria temporária deste teste contém ficheiros root-only.
      spawnSync("sudo", ["-n", "chmod", "-R", "ugo+rwX", root]);
    }
  });
  it.each([
    { APP_USER: "pga\nExecStart=/bin/false" },
    { APP_ROOT: "/opt/pga/../other" },
    { WATCHDOG_APP_NAME: "../pga" },
    { BACKUP_ENABLED: "no" },
    { WATCHDOG_STATE_FILE: "/tmp/outside.json" },
    { INCIDENT_ROOT: "/tmp/outside-incidents" },
  ])("rejects unsafe or conflicting install parameters: %j", params => {
    const result = render(params);
    expect(result.status).not.toBe(0);
    expect(result.stdout).not.toContain("[Service]");
  });
  it("retains old PM2 name and paths when no variables are supplied", () => {
    const result = ecosystem({ APP_ENV_FILE: "/nonexistent/app.env" });
    expect(result.status, result.stderr).toBe(0);
    const app = JSON.parse(result.stdout.trim().split("\n").at(-1)!);
    expect(app.name).toBe("plataforma-ambiental");
    expect(app.cwd).toBe("/opt/plataforma-ambiental/current");
    expect(app.instances).toBe(1);
  });
  it("takes PM2 name from app.env and derives paths from APP_ROOT/APP_ENV_DIR", () => {
    const root = temporaryDirectory();
    fs.writeFileSync(path.join(root, "app.env"), "WATCHDOG_APP_NAME=pga\nPORT=3000\n");
    const result = ecosystem({ APP_ROOT: "/opt/pga", APP_ENV_DIR: root });
    expect(result.status, result.stderr).toBe(0);
    const app = JSON.parse(result.stdout.trim().split("\n").at(-1)!);
    expect(app.name).toBe("pga");
    expect(app.cwd).toBe("/opt/pga/current");
    expect(app.env_production.PORT).toBe("3000");
    expect(app.env_production.NODE_ENV).toBe("production");
  });
  it("gives WATCHDOG_APP_NAME and APP_CURRENT_PATH explicit environment precedence", () => {
    const root = temporaryDirectory();
    fs.writeFileSync(path.join(root, "app.env"), "WATCHDOG_APP_NAME=from-file\n");
    const result = ecosystem({ APP_ENV_DIR: root, WATCHDOG_APP_NAME: "pga", APP_CURRENT_PATH: "/opt/pga/releases/test" });
    expect(result.status, result.stderr).toBe(0);
    const app = JSON.parse(result.stdout.trim().split("\n").at(-1)!);
    expect(app.name).toBe("pga");
    expect(app.cwd).toBe("/opt/pga/releases/test");
  });
});

describe("watchdog isolated crash drills (no real PM2, DB, mail or network)", () => {
  it("detects crash and permits rollback without DB URL or backup directory when disabled", () => {
    const lab = drill();
    const result = lab.run();
    expect(result.status, result.stderr).toBe(0);
    expect(fs.existsSync(lab.backupMarker)).toBe(false);
    expect(fs.existsSync(lab.backupRoot)).toBe(false);
    const rollback = fs.readFileSync(lab.rollbackMarker, "utf8");
    expect(rollback).toContain(`true\n${lab.appRoot}\n${path.join(lab.root, "etc/app.env")}\n${lab.env.PM2_HOME}`);
    const incident = JSON.parse(fs.readFileSync(lab.notificationMarker, "utf8"));
    expect(incident.appName).toBe("pga");
    expect(incident.backupStatus).toBe("disabled");
    expect(incident.recoveryStatus).toContain("rolled_back:");
    expect(incident.logExcerpt).toContain("[REDACTED]");
    expect(incident.logExcerpt).not.toContain("synthetic-secret");
    expect(fs.readFileSync(lab.pm2Marker, "utf8")).toContain(`${lab.env.PM2_HOME}:describe:pga`);
    const statePath = path.join(lab.stateDir, "state.json");
    const state = JSON.parse(fs.readFileSync(statePath, "utf8"));
    expect(Object.keys(state).sort()).toEqual(["lastIncidentAt", "lastRestartCount", "restartEvents"]);
    expect(fs.statSync(statePath).mode & 0o777).toBe(0o600);
    expect(fs.statSync(lab.stateDir).mode & 0o777).toBe(0o700);
  });
  it("does not require a backup script to exist when disabled", () => {
    const lab = drill();
    fs.rmSync(path.join(lab.appRoot, "current/ops/backup-database.sh"));
    const result = lab.run();
    expect(result.status, result.stderr).toBe(0);
    expect(fs.existsSync(lab.rollbackMarker)).toBe(true);
    expect(JSON.parse(fs.readFileSync(lab.notificationMarker, "utf8")).backupStatus).toBe("disabled");
  });
  it("blocks automatic rollback on enabled backup failure", () => {
    const lab = drill({ backupEnabled: "true", backupFails: true });
    const result = lab.run();
    expect(result.status, result.stderr).toBe(0);
    expect(fs.readFileSync(lab.backupMarker, "utf8").trim()).toBe(lab.backupRoot);
    expect(fs.existsSync(lab.rollbackMarker)).toBe(false);
    const incident = JSON.parse(fs.readFileSync(lab.notificationMarker, "utf8"));
    expect(incident.backupStatus).toContain("failed:");
    expect(incident.recoveryStatus).toBe("blocked_backup_failed");
  });
  it("keeps backup enabled by default and rolls back after a successful backup", () => {
    const lab = drill({ backupEnabled: "true" });
    delete (lab.env as Record<string, string | undefined>).BACKUP_ENABLED;
    const result = lab.run();
    expect(result.status, result.stderr).toBe(0);
    expect(fs.existsSync(lab.backupMarker)).toBe(true);
    expect(fs.existsSync(lab.rollbackMarker)).toBe(true);
    expect(JSON.parse(fs.readFileSync(lab.notificationMarker, "utf8")).backupStatus).toContain("ok:/tmp/synthetic-backup.sql.gz");
  });
  it("can capture a missing PM2 app and respects cooldown on the second inspection", () => {
    const lab = drill({ missing: true, autoRollback: false });
    expect(lab.run().status).toBe(0);
    const before = fs.readFileSync(lab.notificationMarker, "utf8");
    expect(JSON.parse(before).pm2Status).toBe("missing");
    expect(JSON.parse(before).recoveryStatus).toBe("not_requested");
    expect(lab.run().status).toBe(0);
    expect(fs.readdirSync(path.join(lab.stateDir, "incidents"))).toHaveLength(1);
    expect(fs.readFileSync(lab.notificationMarker, "utf8")).toBe(before);
    expect(fs.existsSync(lab.rollbackMarker)).toBe(false);
  });
  it("does not flag a healthy target just because another app is errored", () => {
    const lab = drill({ restarts: 0 });
    const result = lab.run();
    expect(result.status, result.stderr).toBe(0);
    expect(fs.existsSync(lab.notificationMarker)).toBe(false);
    expect(fs.existsSync(lab.backupMarker)).toBe(false);
    expect(fs.existsSync(lab.rollbackMarker)).toBe(false);
  });
});
