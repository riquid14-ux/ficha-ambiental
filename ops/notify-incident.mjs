import fs from "node:fs/promises";
import { pathToFileURL } from "node:url";
import nodemailer from "nodemailer";

const CORPORATE_FROM = "no-reply.northstart.mailrelay@startcampus.pt";

/** Local policy validation only. No network access or disclosure of credentials. */
export function incidentSmtpOptions(env = process.env) {
  const host = (env.SMTP_HOST || "").trim();
  if (!host) return null;
  if (!env.SMTP_USER || !env.SMTP_PASS) return null;
  const port = Number(env.SMTP_PORT || 587);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("SMTP_PORT inválido");
  const rawRequireTls = (env.SMTP_REQUIRE_TLS || "true").trim().toLowerCase();
  if (!["true", "false"].includes(rawRequireTls)) throw new Error("SMTP_REQUIRE_TLS deve ser true ou false");
  const requireTLS = rawRequireTls === "true";
  const corporate = env.STAND_RUNTIME_MODE?.trim().toLowerCase() === "corporate";
  if (corporate && (!requireTLS || port !== 587 || env.SMTP_SECURE === "true")) {
    throw new Error("SMTP corporativo exige SMTP_REQUIRE_TLS=true e STARTTLS na porta 587, sem TLS implícito");
  }
  const from = env.SMTP_FROM || CORPORATE_FROM;
  if (corporate && from.trim().toLowerCase() !== CORPORATE_FROM) {
    throw new Error("SMTP corporativo só permite o remetente no-reply.northstart.mailrelay@startcampus.pt");
  }
  if (requireTLS && env.NODE_TLS_REJECT_UNAUTHORIZED === "0") {
    throw new Error("SMTP com TLS obrigatório não permite NODE_TLS_REJECT_UNAUTHORIZED=0");
  }
  if (![undefined, "", "true", "false"].includes(env.SMTP_SECURE)) {
    throw new Error("SMTP_SECURE deve ser true ou false");
  }
  if (env.SMTP_SECURE && (env.SMTP_SECURE === "true") !== (port === 465)) {
    throw new Error("SMTP_SECURE incompatível com a porta: usar false para STARTTLS, true apenas para 465");
  }
  return {
    host,
    port,
    secure: port === 465,
    requireTLS,
    ignoreTLS: false,
    opportunisticTLS: false,
    tls: { rejectUnauthorized: true, minVersion: "TLSv1.2" },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  };
}

export async function sendIncidentEmail(incident, env = process.env) {
  // Check host first so an unconfigured relay always produces the requested warning.
  if (!(env.SMTP_HOST || "").trim()) {
    console.warn("[incident] Email desativado: SMTP_HOST não configurado");
    return { sent: false, reason: "smtp_not_configured" };
  }
  const recipients = (env.INCIDENT_EMAIL_RECIPIENTS || "")
    .split(",")
    .map(value => value.trim())
    .filter(Boolean);
  if (recipients.length < 2) {
    console.warn("[incident] Configure pelo menos dois INCIDENT_EMAIL_RECIPIENTS");
    return { sent: false, reason: "recipients_not_configured" };
  }
  const options = incidentSmtpOptions(env);
  if (!options) {
    console.warn("[incident] SMTP incompleto: configure SMTP_USER e SMTP_PASS");
    return { sent: false, reason: "smtp_not_configured" };
  }
  const transporter = nodemailer.createTransport(options);
  try {
    const info = await transporter.sendMail({
      from: env.SMTP_FROM || CORPORATE_FROM,
      to: recipients,
      subject: `[CRÍTICO] Crash-loop ${incident.appName} — ${incident.incidentId}`,
      text: [
        `Foi detectado um crash-loop em ${incident.appName}.`,
        `Incidente: ${incident.incidentId}`,
        `Data UTC: ${incident.detectedAt}`,
        `Estado PM2: ${incident.pm2Status}`,
        `Reinícios na janela: ${incident.restartCount}`,
        `Backup: ${incident.backupStatus}`,
        `Recuperação: ${incident.recoveryStatus}`,
        `Directório seguro do incidente: ${incident.incidentDirectory}`,
        "",
        "Excerto sanitizado:",
        incident.logExcerpt,
      ].join("\n"),
    });
    const accepted = (info.accepted || []).map(value => String(value).toLowerCase());
    const sent = recipients.every(value => accepted.includes(value.toLowerCase()));
    return sent ? { sent: true } : { sent: false, reason: "smtp_recipients_rejected" };
  } catch {
    // SMTP responses can contain credentials or addresses; expose no raw error.
    throw new Error("Entrega SMTP falhou; verificar relay, STARTTLS e autenticação nos logs internos");
  } finally {
    transporter.close();
  }
}

async function dispatchGitHubIncident(incident, env) {
  // Phase 1: incident data must not leave Start Campus, even if old tokens exist.
  if (env.STAND_RUNTIME_MODE?.trim().toLowerCase() === "corporate") {
    console.warn("[incident] Dispatch GitHub desativado em modo corporate");
    return { sent: false, reason: "github_disabled_corporate" };
  }
  const token = env.GITHUB_INCIDENT_TOKEN;
  const repository = env.GITHUB_INCIDENT_REPOSITORY;
  if (!token || !repository) {
    console.warn("[incident] Dispatch GitHub não configurado");
    return { sent: false, reason: "github_not_configured" };
  }

  const response = await fetch(`https://api.github.com/repos/${repository}/dispatches`, {
    method: "POST",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
      "User-Agent": "start-campus-environmental-watchdog",
    },
    body: JSON.stringify({
      event_type: "production_crash",
      client_payload: {
        incident_id: incident.incidentId,
        app_name: incident.appName,
        detected_at: incident.detectedAt,
        pm2_status: incident.pm2Status,
        restart_count: incident.restartCount,
        backup_status: incident.backupStatus,
        recovery_status: incident.recoveryStatus,
        log_excerpt: String(incident.logExcerpt).slice(0, 12000),
      },
    }),
  });
  if (!response.ok) throw new Error(`GitHub dispatch falhou (${response.status})`);
  return { sent: true };
}

export async function notifyIncident(incident, env = process.env) {
  const results = await Promise.allSettled([sendIncidentEmail(incident, env), dispatchGitHubIncident(incident, env)]);
  const failed = results.filter(result => result.status === "rejected");
  // Do not print arbitrary provider errors or request payloads.
  for (const _result of failed) console.error("[incident] Falha na entrega do alerta; verificar configuração dos canais internos");
  const delivered = results.filter(result => result.status === "fulfilled" && result.value?.sent === true);
  if (delivered.length === 0) console.error("[incident] Nenhum canal de alerta ficou disponível");
  return delivered.length > 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const incidentPath = process.argv[2];
  if (!incidentPath) throw new Error("Uso: node ops/notify-incident.mjs <incident.json>");
  const incident = JSON.parse(await fs.readFile(incidentPath, "utf8"));
  if (!await notifyIncident(incident)) process.exitCode = 1;
}
