import nodemailer from "nodemailer";
import * as db from "./db";
import { NORTHSTART_NAME, NORTHSTART_OWNER } from "../shared/northstart-brand";

const PLATFORM_URL = (
  process.env.APP_BASE_URL || "https://stand.startcampus.pt"
).replace(/\/$/, "");

// Email configuration - stored in app_settings, configurable by admin
// Default: uses a generic SMTP config that IT can replace
interface EmailConfig {
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPass: string;
  fromEmail: string;
  fromName: string;
  enabled: boolean;
}

const DEFAULT_CONFIG: EmailConfig = {
  smtpHost: process.env.SMTP_HOST || "smtp.gmail.com",
  smtpPort: Number(process.env.SMTP_PORT) || 587,
  smtpUser: process.env.SMTP_USER || "",
  smtpPass: process.env.SMTP_PASS || "",
  fromEmail: process.env.SMTP_FROM || "apoioamb@startcampus.pt",
  fromName: `${NORTHSTART_NAME} · ${NORTHSTART_OWNER}`,
  enabled: !!(process.env.SMTP_HOST && process.env.SMTP_USER),
};

async function getEmailConfig(): Promise<EmailConfig> {
  try {
    const database = await db.getDb();
    if (!database) return DEFAULT_CONFIG;
    const { sql } = await import("drizzle-orm");
    const rows = await database.execute(
      sql`SELECT \`key\`, value FROM app_settings WHERE \`key\` LIKE 'email_%'`
    );
    const settings: Record<string, string> = {};
    for (const row of (rows as any)[0] || []) {
      settings[row.key] = row.value;
    }
    return {
      smtpHost: settings.email_smtp_host || DEFAULT_CONFIG.smtpHost,
      smtpPort: Number(settings.email_smtp_port) || DEFAULT_CONFIG.smtpPort,
      smtpUser: settings.email_smtp_user || DEFAULT_CONFIG.smtpUser,
      smtpPass: settings.email_smtp_pass || DEFAULT_CONFIG.smtpPass,
      fromEmail: settings.email_from || DEFAULT_CONFIG.fromEmail,
      fromName: settings.email_from_name || DEFAULT_CONFIG.fromName,
      enabled: settings.email_enabled === undefined ? DEFAULT_CONFIG.enabled : settings.email_enabled === "true",
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

function createTransporter(config: EmailConfig) {
  return nodemailer.createTransport({
    host: config.smtpHost,
    port: config.smtpPort,
    secure: config.smtpPort === 465,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    auth: {
      user: config.smtpUser,
      pass: config.smtpPass,
    },
  });
}

// Base HTML template for all emails
function wrapHtml(title: string, body: string): string {
  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>${title}</title></head>
<body style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background: #f5f5f5;">
  <div style="background: white; border-radius: 8px; padding: 30px; box-shadow: 0 2px 8px rgba(0,0,0,0.1);">
    <div style="text-align: center; margin-bottom: 20px;">
      <h2 style="color: #0A3638; margin: 0;">${NORTHSTART_NAME}</h2>
      <p style="color: #666; font-size: 12px; margin: 4px 0 0;">Start Campus — Sines, Portugal</p>
    </div>
    <hr style="border: none; border-top: 2px solid #00C159; margin: 20px 0;">
    ${body}
    <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;">
    <p style="color: #999; font-size: 11px; text-align: center;">
      ${NORTHSTART_OWNER} · Equipa de Ambiente e Sustentabilidade<br>
      Este email foi enviado automaticamente por ${NORTHSTART_NAME}.<br>
      Em caso de dúvida, contacte <a href="mailto:apoioamb@startcampus.pt">apoioamb@startcampus.pt</a>
    </p>
  </div>
</body>
</html>`;
}

// ─── Email Templates ──────────────────────────────────────────────────────

export async function sendFichaSubmittedNotification(
  submissionId: number,
  weekNumber: number,
  weekYear: number,
  companyName: string,
  projectCode: string,
  raaEmails: string[]
): Promise<boolean> {
  const config = await getEmailConfig();
  if (!config.enabled || raaEmails.length === 0) {
    console.log("[Email] Notifications disabled or no RAA emails. Skipping.");
    return false;
  }
  const subject = `[${NORTHSTART_NAME}] Nova Ficha Submetida — ${projectCode} Semana ${weekNumber}/${weekYear}`;
  const body = `
    <h3 style="color: #333;">Nova Ficha de Controlo Submetida</h3>
    <table style="width: 100%; border-collapse: collapse; margin: 15px 0;">
      <tr><td style="padding: 8px; border-bottom: 1px solid #eee; color: #666; width: 40%;">Projeto:</td><td style="padding: 8px; border-bottom: 1px solid #eee; font-weight: bold;">${projectCode}</td></tr>
      <tr><td style="padding: 8px; border-bottom: 1px solid #eee; color: #666;">Semana:</td><td style="padding: 8px; border-bottom: 1px solid #eee; font-weight: bold;">${weekNumber}/${weekYear}</td></tr>
      <tr><td style="padding: 8px; border-bottom: 1px solid #eee; color: #666;">Empresa:</td><td style="padding: 8px; border-bottom: 1px solid #eee; font-weight: bold;">${companyName}</td></tr>
      <tr><td style="padding: 8px; border-bottom: 1px solid #eee; color: #666;">Ficha ID:</td><td style="padding: 8px; border-bottom: 1px solid #eee;">#${submissionId}</td></tr>
    </table>
    <p style="color: #333;">Esta ficha aguarda a sua revisão na plataforma.</p>
    <div style="text-align: center; margin: 20px 0;">
      <a href="${PLATFORM_URL}/revisao" style="display: inline-block; background: #16a34a; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: bold;">Rever Ficha</a>
    </div>`;
  try {
    const transporter = createTransporter(config);
    await transporter.sendMail({
      from: `"${config.fromName}" <${config.fromEmail}>`,
      to: raaEmails.join(", "),
      subject,
      html: wrapHtml(subject, body),
    });
    console.log(
      `[Email] Ficha submitted notification sent to ${raaEmails.length} RAA(s)`
    );
    return true;
  } catch (err) {
    console.warn("[Email] Failed to send ficha submitted notification:", err);
    return false;
  }
}

export async function sendFichaReviewedNotification(
  submissionId: number,
  weekNumber: number,
  weekYear: number,
  projectCode: string,
  status: "approved" | "rejected",
  reviewNotes: string | null,
  submitterEmail: string
): Promise<boolean> {
  const config = await getEmailConfig();
  if (!config.enabled || !submitterEmail) {
    console.log(
      "[Email] Notifications disabled or no submitter email. Skipping."
    );
    return false;
  }
  const isApproved = status === "approved";
  const statusLabel = isApproved ? "Aprovada" : "Rejeitada";
  const statusColor = isApproved ? "#16a34a" : "#dc2626";
  const subject = `[${NORTHSTART_NAME}] Ficha ${statusLabel} — ${projectCode} Semana ${weekNumber}/${weekYear}`;
  const body = `
    <h3 style="color: #333;">Ficha de Controlo ${statusLabel}</h3>
    <div style="background: ${isApproved ? "#f0fdf4" : "#fef2f2"}; border-left: 4px solid ${statusColor}; padding: 12px 16px; margin: 15px 0; border-radius: 4px;">
      <strong style="color: ${statusColor};">${isApproved ? "✓" : "✗"} ${statusLabel}</strong>
    </div>
    <table style="width: 100%; border-collapse: collapse; margin: 15px 0;">
      <tr><td style="padding: 8px; border-bottom: 1px solid #eee; color: #666; width: 40%;">Projeto:</td><td style="padding: 8px; border-bottom: 1px solid #eee; font-weight: bold;">${projectCode}</td></tr>
      <tr><td style="padding: 8px; border-bottom: 1px solid #eee; color: #666;">Semana:</td><td style="padding: 8px; border-bottom: 1px solid #eee; font-weight: bold;">${weekNumber}/${weekYear}</td></tr>
      <tr><td style="padding: 8px; border-bottom: 1px solid #eee; color: #666;">Ficha ID:</td><td style="padding: 8px; border-bottom: 1px solid #eee;">#${submissionId}</td></tr>
    </table>
    ${reviewNotes ? `<div style="background: #f9fafb; padding: 12px 16px; border-radius: 4px; margin: 15px 0;"><strong>Notas da revisão:</strong><p style="margin: 8px 0 0; color: #333;">${reviewNotes}</p></div>` : ""}
    ${!isApproved ? `<p style="color: #333;">Por favor, reveja as observações e resubmeta a ficha corrigida.</p><div style="text-align: center; margin: 20px 0;"><a href="${PLATFORM_URL}/ficha" style="display: inline-block; background: #dc2626; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: bold;">Corrigir Ficha</a></div>` : '<p style="color: #333;">A ficha foi aprovada com sucesso. Não é necessária nenhuma ação adicional.</p>'}`;
  try {
    const transporter = createTransporter(config);
    await transporter.sendMail({
      from: `"${config.fromName}" <${config.fromEmail}>`,
      to: submitterEmail,
      subject,
      html: wrapHtml(subject, body),
    });
    console.log(
      `[Email] Ficha ${status} notification sent to ${submitterEmail}`
    );
    return true;
  } catch (err) {
    console.warn("[Email] Failed to send ficha reviewed notification:", err);
    return false;
  }
}

export async function sendInvitationEmail(
  recipientEmail: string,
  recipientName: string | null,
  companyName: string,
  roleName: string,
  invitedByName: string
): Promise<boolean> {
  const config = await getEmailConfig();
  if (!config.enabled) {
    console.log("[Email] Notifications disabled. Skipping invitation email.");
    return false;
  }
  const subject = `[${NORTHSTART_NAME}] Convite — Start Campus`;
  const body = `
    <h3 style="color: #333;">Bem-vindo ao ${NORTHSTART_NAME}</h3>
    <p style="color: #333;">Olá${recipientName ? ` ${recipientName}` : ""},</p>
    <p style="color: #333;">Foi convidado(a) por <strong>${invitedByName}</strong> para aceder ao ${NORTHSTART_NAME}, a plataforma de gestão ambiental da Start Campus.</p>
    <table style="width: 100%; border-collapse: collapse; margin: 15px 0;">
      <tr><td style="padding: 8px; border-bottom: 1px solid #eee; color: #666; width: 40%;">Empresa:</td><td style="padding: 8px; border-bottom: 1px solid #eee; font-weight: bold;">${companyName}</td></tr>
      <tr><td style="padding: 8px; border-bottom: 1px solid #eee; color: #666;">Função:</td><td style="padding: 8px; border-bottom: 1px solid #eee; font-weight: bold;">${roleName}</td></tr>
      <tr><td style="padding: 8px; border-bottom: 1px solid #eee; color: #666;">Email de acesso:</td><td style="padding: 8px; border-bottom: 1px solid #eee;">${recipientEmail}</td></tr>
    </table>
    <p style="color: #333;">No primeiro acesso, seleccione <strong>Criar conta</strong>, utilize este email e defina uma palavra-passe pessoal.</p>
    <p style="color: #e11d48; font-size: 13px;">⚠️ Nunca partilhe a sua palavra-passe com outras pessoas.</p>
    <div style="text-align: center; margin: 20px 0;">
      <a href="${PLATFORM_URL}" style="display: inline-block; background: #16a34a; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: bold;">Aceder à Plataforma</a>
    </div>`;
  try {
    const transporter = createTransporter(config);
    await transporter.sendMail({
      from: `"${config.fromName}" <${config.fromEmail}>`,
      to: recipientEmail,
      subject,
      html: wrapHtml(subject, body),
    });
    console.log(`[Email] Invitation sent to ${recipientEmail}`);
    return true;
  } catch (err) {
    console.warn("[Email] Failed to send invitation email:", err);
    return false;
  }
}

export async function sendAccessDeniedNotification(
  attemptEmail: string
): Promise<boolean> {
  const config = await getEmailConfig();
  if (!config.enabled) return false;
  const subject = `[${NORTHSTART_NAME}] Tentativa de acesso não autorizada — ${attemptEmail}`;
  const body = `
    <h3 style="color: #333;">Tentativa de Acesso Registada</h3>
    <p style="color: #333;">O email <strong>${attemptEmail}</strong> tentou aceder à plataforma mas não tem permissões.</p>
    <p style="color: #666; font-size: 13px;">Se pretende conceder acesso, crie um convite na secção Administração da plataforma.</p>`;
  try {
    const transporter = createTransporter(config);
    await transporter.sendMail({
      from: `"${config.fromName}" <${config.fromEmail}>`,
      to: config.fromEmail, // Send to admin email
      subject,
      html: wrapHtml(subject, body),
    });
    return true;
  } catch (err) {
    console.warn("[Email] Failed to send access denied notification:", err);
    return false;
  }
}

export async function sendFichaDeletedNotification(
  toEmail: string,
  companyName: string,
  weekNumber: number,
  weekYear: number,
  deletedByName: string,
  deletedAt: string
): Promise<boolean> {
  const config = await getEmailConfig();
  if (!config.enabled) return false;
  const subject = `[${NORTHSTART_NAME}] Ficha Semanal Eliminada — S${weekNumber}/${weekYear}`;
  const body = `
    <h3 style="color: #d32f2f;">Ficha Semanal Eliminada</h3>
    <p style="color: #333;">A ficha semanal da empresa <strong>${companyName}</strong> referente à <strong>Semana ${weekNumber}/${weekYear}</strong> foi eliminada.</p>
    <table style="border-collapse: collapse; margin: 16px 0;">
      <tr><td style="padding: 6px 12px; color: #666;">Eliminada por:</td><td style="padding: 6px 12px; font-weight: bold;">${deletedByName}</td></tr>
      <tr><td style="padding: 6px 12px; color: #666;">Data/Hora:</td><td style="padding: 6px 12px;">${deletedAt}</td></tr>
    </table>
    <p style="color: #666; font-size: 13px;">Se considera que esta eliminação foi um erro, contacte o administrador da plataforma.</p>`;
  try {
    const transporter = createTransporter(config);
    await transporter.sendMail({
      from: `"${config.fromName}" <${config.fromEmail}>`,
      to: toEmail,
      subject,
      html: wrapHtml(subject, body),
    });
    return true;
  } catch (err) {
    console.warn("[Email] Failed to send deletion notification:", err);
    return false;
  }
}

export async function sendDeadlineReminderEmail(params: {
  to: string;
  recipientName: string;
  eventName: string;
  daysLeft: number;
  deadlineDate: string;
  projectId: number | null;
  category: string | null;
}): Promise<boolean> {
  const config = await getEmailConfig();
  if (!config.enabled) return false;

  const urgencyColor =
    params.daysLeft <= 7
      ? "#d32f2f"
      : params.daysLeft <= 15
        ? "#f57c00"
        : "#1976d2";
  const urgencyLabel =
    params.daysLeft <= 7
      ? "URGENTE"
      : params.daysLeft <= 15
        ? "ATENÇÃO"
        : "LEMBRETE";

  const subject = `[${urgencyLabel}] Prazo em ${params.daysLeft} dias — ${params.eventName}`;
  const body = `
    <h3 style="color: ${urgencyColor};">${urgencyLabel}: Prazo a Aproximar-se</h3>
    <p style="color: #333;">Olá <strong>${params.recipientName}</strong>,</p>
    <p style="color: #333;">O seguinte entregável tem prazo em <strong style="color: ${urgencyColor};">${params.daysLeft} dias</strong>:</p>
    <table style="border-collapse: collapse; margin: 16px 0; border: 1px solid #e0e0e0;">
      <tr><td style="padding: 8px 14px; color: #666; background: #f5f5f5;">Entregável:</td><td style="padding: 8px 14px; font-weight: bold;">${params.eventName}</td></tr>
      <tr><td style="padding: 8px 14px; color: #666; background: #f5f5f5;">Data limite:</td><td style="padding: 8px 14px; font-weight: bold; color: ${urgencyColor};">${params.deadlineDate}</td></tr>
      ${params.category ? `<tr><td style="padding: 8px 14px; color: #666; background: #f5f5f5;">Categoria:</td><td style="padding: 8px 14px;">${params.category}</td></tr>` : ""}
      <tr><td style="padding: 8px 14px; color: #666; background: #f5f5f5;">Dias restantes:</td><td style="padding: 8px 14px; font-weight: bold; color: ${urgencyColor};">${params.daysLeft} dias</td></tr>
    </table>
    <p style="color: #666; font-size: 13px;">Este é um lembrete automático do ${NORTHSTART_NAME}. Aceda à plataforma para mais detalhes.</p>`;

  try {
    const transporter = createTransporter(config);
    await transporter.sendMail({
      from: `"${config.fromName}" <${config.fromEmail}>`,
      to: params.to,
      subject,
      html: wrapHtml(subject, body),
    });
    return true;
  } catch (err) {
    console.warn("[Email] Failed to send deadline reminder:", err);
    return false;
  }
}

/**
 * Envia resumos de operação para uma lista de distribuição corporativa. A lista
 * é ambiente-específica e não reside na base de dados nem no repositório.
 */
export async function sendOperationalSummaryEmail(params: {
  title: string;
  content: string;
}): Promise<boolean> {
  const config = await getEmailConfig();
  const recipients = (process.env.ALERT_EMAIL_RECIPIENTS || "")
    .split(",")
    .map(value => value.trim())
    .filter(Boolean);
  if (!config.enabled || recipients.length === 0) return false;
  try {
    await createTransporter(config).sendMail({
      from: `"${config.fromName}" <${config.fromEmail}>`,
      to: recipients.join(", "),
      subject: params.title,
      html: wrapHtml(
        params.title,
        `<h3 style="color:#333;">${params.title}</h3><p style="color:#333;white-space:pre-line;">${params.content.replace(/[&<>]/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[character] || character)}</p>`
      ),
    });
    return true;
  } catch (error) {
    console.warn("[Email] Falha no resumo operacional:", error);
    return false;
  }
}

export async function sendAccessInvitationEmail(input: { to: string; name: string; company: string; role: string; projectCodes: string[]; token: string }): Promise<"sent" | "failed" | "disabled"> {
  const config = await getEmailConfig();
  if (!config.enabled || !config.smtpHost || !config.smtpUser || !config.smtpPass) return "disabled";
  const escape = (value: string) => value.replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
  const link = `${PLATFORM_URL}/login?invite=${encodeURIComponent(input.token)}&email=${encodeURIComponent(input.to)}`;
  const subject = `[${NORTHSTART_NAME}] O seu acesso foi aprovado`;
  const html = wrapHtml(subject, `<h3>Convite aprovado</h3><p>Olá ${escape(input.name)},</p><p>A Administração aprovou o seu acesso à NorthStart.</p><p><strong>Empresa:</strong> ${escape(input.company)}<br><strong>Perfil:</strong> ${escape(input.role)}<br><strong>Projetos:</strong> ${escape(input.projectCodes.join(", "))}</p><p>Utilize o botão abaixo para criar a sua conta com este email e uma palavra-passe pessoal. O convite é de uso único e válido durante 7 dias.</p><p><a href="${escape(link)}">Aceitar convite e criar conta</a></p><p>Não partilhe este link nem a sua palavra-passe.</p>`);
  try {
    const info = await createTransporter(config).sendMail({ from: `"${config.fromName}" <${config.fromEmail}>`, to: input.to, subject, html });
    return (info.accepted || []).some((recipient: unknown) => String(recipient).toLowerCase() === input.to.toLowerCase()) ? "sent" : "failed";
  } catch (error) { console.warn("[Email] Access invitation send failed", error); return "failed"; }
}
