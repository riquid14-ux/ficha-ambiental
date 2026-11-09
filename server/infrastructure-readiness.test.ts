import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";

const root = resolve(import.meta.dirname, "..");
const source = (file: string) => readFileSync(resolve(root, file), "utf8");
const cleanEnvironment = () => ({ PATH: process.env.PATH, HOME: process.env.HOME, NODE_ENV: "test", CI: "true" });

describe("preparação para a infraestrutura Fase 1", () => {
  it("inclui upstream legado com dois nós e documenta os guards obrigatórios do WAF aceite", () => {
    const nginx = source("ops/nginx/stand.conf.example");
    expect(nginx).toContain("upstream stand_app_nodes");
    expect(nginx).toContain("server 10.20.40.14:3000");
    expect(nginx).toContain("server 10.20.40.15:3000");
    expect(nginx).toContain("X-Forwarded-For");
    expect(nginx).toContain("/api/health/ready");
    const guide = source("docs/GUIA_PRATICO_FASE_1_START_CAMPUS.md");
    expect(guide).toContain("O WAF deve eliminar cabeçalhos encaminhados fornecidos pelo cliente");
    expect(guide).toContain("A porta 3000 não é publicada para a Internet");
    expect(guide).toContain("Bloquear todo `/api/scheduled/` no ingresso público");
    expect(guide).toContain("O BunkerWeb não deve acrescentar uma segunda política conflitante");
  });

  it("mantém timers opcionais com token dedicado sem os instalar nos dois nós de Fase 1", () => {
    const scheduler = source("ops/run-scheduled-reminder.mjs");
    const timer = source("ops/systemd/plataforma-weekly-reminder.timer");
    expect(scheduler).toContain("SCHEDULER_TOKEN");
    expect(scheduler).toContain("weekly|deadline");
    expect(timer).toContain("Persistent=true");
    expect(source("ops/systemd/plataforma-weekly-reminder.service")).toContain("/usr/bin/env node");
    const guide = source("docs/GUIA_PRATICO_FASE_1_START_CAMPUS.md");
    expect(guide).toContain("Os lembretes são chamados pelo Manager em apenas um App server de cada vez, com o segundo como fallback");
    expect(guide).toContain("Não instalar os timers locais dos dois nós");
    expect(guide).toContain("não presumir envio exatamente uma vez");
  });

  it("inclui carga explícita apenas de assets públicos em NFS ou S3 corporativo", () => {
    const migration = source("ops/migrate-brand-assets.mjs");
    expect(migration).toContain("S3_SECRET_ACCESS_KEY");
    expect(migration).toContain("PutObjectCommand");
    expect(migration).toContain("start-campus-7_9876e6c3.jpg");
    expect(migration).toContain("nunca importa um diretório recursivamente");
    expect(migration).toContain("não o guia de marca ou documentos privados");
    expect(migration).toContain('["s3", "filesystem"].includes(provider)');
    expect(migration).toContain('provider === "filesystem") await putFile(root, key, bytes)');
    expect(migration).toContain("O_NOFOLLOW");
    expect(migration).toContain("O_EXCL");
    expect(migration).toContain("stat.nlink !== 1");
    expect(migration).toContain("stat.size > 80 * 1024 * 1024");
    expect(migration).toContain("Existing NFS mount only, never mkdir root");
    expect(migration).toContain("Configured root is not an NFS filesystem");
    expect(migration).toContain("mode: 0o750");
    expect(migration).toContain("handle.chmod(0o640)");
    expect(migration).toContain("await fs.rename(anchor(directory, temporary), anchor(directory, name))");
    expect(migration).not.toContain("client/public");
    expect(migration).not.toMatch(/dotenv|readdir\s*\(/);
  });

  it("lista chaves técnicas aprovadas offline sem credenciais nem escrita e rejeita sets arbitrários", () => {
    const script = resolve(root, "ops/migrate-brand-assets.mjs");
    const list = (set: string) => spawnSync("node", [script, "--list", "--set", set], { encoding: "utf8", env: cleanEnvironment(), timeout: 10_000 });
    const artwork = list("northstart");
    expect(artwork.error).toBeUndefined();
    expect(artwork.status).toBe(0);
    expect(artwork.stderr).toBe("");
    const manifest = JSON.parse(artwork.stdout);
    expect(manifest.set).toBe("northstart");
    expect(manifest.assets).toHaveLength(13);
    expect(manifest.assets).toContainEqual({ filename: "northstart-logo-light_d128e7d2.png", key: "northstart-logo-light_d128e7d2.png" });
    expect(manifest.assets).toContainEqual({ filename: "northstart-logo-dark_11fb87e3.png", key: "northstart-logo-dark_11fb87e3.png" });
    for (const asset of manifest.assets) {
      expect(asset.filename).toBe(asset.key);
      expect(asset.key).toMatch(/^northstart-[a-z0-9-]+_[a-f0-9]+\.png$/);
      expect(asset.key).not.toMatch(/\.\.|[/\\]/);
    }
    const film = list("film");
    expect(film.status).toBe(0);
    expect(JSON.parse(film.stdout).assets).toEqual([{ filename: "northstart-welcome-20261107.mp4", key: "branding/northstart-welcome-20261107.mp4" }]);
    const invalid = list("synthetic-private-directory");
    expect(invalid.status).not.toBe(0);
    expect(invalid.stderr).toContain("--set deve ser legacy, northstart, media, film ou all");
    expect(invalid.stdout).toBe("");
  });
});
