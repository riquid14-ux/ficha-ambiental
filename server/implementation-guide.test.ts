import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const guide = readFileSync(resolve(root, "docs/GUIA_PRATICO_FASE_1_START_CAMPUS.md"), "utf8");
const releaseGuide = readFileSync(resolve(root, "handover/RELEASE_OFFLINE.md"), "utf8");

describe("guia prático de implementação", () => {
  it("cobre a arquitetura aceite de Fase 1 com nome público e identificadores técnicos separados", () => {
    expect(guide).toMatch(/^# North Start — implementação da Fase 1 na Start Campus/);
    for (const component of ["HAProxy L4", "BunkerWeb 1.6.16", "MariaDB Galera", "Synology", "NFSv4.1", "Valkey", "SharePoint", "relay interno", "ACC", "Squid", "BMS"]) {
      expect(guide).toContain(component);
    }
    for (const setting of ["APP_USER=pga", "APP_ROOT=/opt/pga", "APP_ENV_FILE=/etc/pga/app.env", "PM2_HOME=/var/lib/pga/.pm2", "STAND_RUNTIME_MODE=corporate", "STORAGE_PROVIDER=filesystem", "STORAGE_ROOT=/srv/pga/files"]) {
      expect(guide).toContain(setting);
    }
    expect(guide).toContain("A Fase 2 Operação/BMS permanece separada");
  });

  it("usa apenas marcadores para segredos e exige canais e privilégios seguros", () => {
    expect(guide).toContain("Não contém segredos nem dados do ambiente de desenvolvimento");
    expect(guide).toContain("preenchendo os valores reais apenas em `/etc/pga/app.env` e no cofre corporativo");
    expect(guide).toContain("Não copiar esse ficheiro para `current`, para o tarball ou para o Git");
    expect(guide).toContain("O utilizador de runtime deve ter apenas os privilégios aplicacionais");
    const settings = [...guide.matchAll(/^(DATABASE_URL|JWT_SECRET|VALKEY_URL|SCHEDULER_TOKEN|SMTP_PASS)=(.+)$/gm)];
    expect(settings.map(([, name]) => name).sort()).toEqual(["DATABASE_URL", "JWT_SECRET", "SCHEDULER_TOKEN", "SMTP_PASS", "VALKEY_URL"].sort());
    for (const [, , value] of settings) expect(value).toContain("SEGREDO");
    expect(guide).toContain("SMTP_REQUIRE_TLS=true");
    expect(guide).toContain("Não desativar a validação de certificados");
    expect(guide).not.toMatch(/NODE_TLS_REJECT_UNAUTHORIZED=0|SMTP_REQUIRE_TLS=false|rejectUnauthorized:\s*false/);
    expect(guide).toContain("Bloquear todo `/api/scheduled/` no ingresso público");
    expect(guide).toContain("Não instalar os timers locais dos dois nós");
    expect(guide).toContain("não constituem um contador global");
    expect(guide).toContain("incident-triage.yml");
    expect(guide).toContain("deve permanecer inativo");
  });

  it("substitui o guia legado por baseline única e deploy offline sem migrar dados Dev", () => {
    expect(guide).toContain("03_BASE_DE_DADOS_FRESH_START/");
    expect(guide).toContain("Não carregar dados Dev nem executar todas as migrações históricas");
    expect(guide).toContain("utf8mb4_unicode_ci");
    expect(guide).toContain("Nunca lançar migrações destrutivas automaticamente durante um deploy");
    expect(guide).toContain("O nó APP não faz `git clone`, `pnpm install` nem chamadas à Internet durante a instalação");
    expect(guide).toContain("handover/RELEASE_OFFLINE.md");
    expect(guide).toContain("Não atualizar os dois simultaneamente");
    expect(guide).toContain("O rollback de código não desfaz alterações da base de dados nem apaga ficheiros");
    expect(releaseGuide).toMatch(/^# North Start — releases offline para PGA/);
    for (const artifact of ["dist/", "node_modules/", "RELEASE_MANIFEST.json", "NATIVE_MODULES.txt", ".tar.gz.sha256"]) {
      expect(releaseGuide).toContain(artifact);
    }
    expect(releaseGuide).toContain("Não incluir `.env`, chaves, dumps, logs operacionais, uploads ou dados de desenvolvimento");
    expect(releaseGuide).toContain("checksum comprova integridade, **não a identidade do autor**");
    expect(releaseGuide).toContain("Sem `DATABASE_URL`, exige `ready=503/not_ready`");
    expect(releaseGuide).toContain("termina com código não zero, mesmo que o rollback recupere");
  });

  it("documenta drills de aceitação e distingue prova de laboratório de infraestrutura real", () => {
    expect(guide).toContain("## 8. Drills de aceitação nas máquinas Start Campus");
    for (const drill of ["login e sessão cruzada", "leitura autorizada e não autorizada", "queda e regresso do Valkey", "failover VIP DB", "NFS indisponível e recuperação", "relay STARTTLS", "Manager e lembretes", "release falhada e rollback", "restauro DB e ficheiros num ambiente isolado"]) {
      expect(guide).toContain(drill);
    }
    expect(guide).toContain("Não declara validado um VIP Galera, mount NFS remoto, WAF ou relay ao qual o laboratório não teve acesso");
    expect(guide).toContain("A readiness depende da base de dados, não do Valkey ou de serviços externos opcionais");
    expect(guide).toContain("não significa que uploads funcionem durante uma indisponibilidade NFS");
    expect(guide).toContain("Só fechar a alteração após IT, Segurança e equipa Ambiental registarem os resultados reais");
  });
});
