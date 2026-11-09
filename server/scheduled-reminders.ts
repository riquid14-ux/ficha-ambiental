import { Request, Response } from "express";
import { isAuthorizedSchedulerRequest } from "./scheduled-auth";
import * as db from "./db";
import { sendDeadlineReminderEmail, sendOperationalSummaryEmail } from "./email";
import { daysUntilDeadline, isPlanReminderDay } from "./plan-reminders";
import { sendSummaryOnce, summaryPeriodKeys, type SummaryStatus } from "./scheduler-summary";

/**
 * Deadline reminder handler - called by Heartbeat cron daily at 08:00 UTC.
 * Checks calendar events with upcoming deadlines and sends email notifications
 * to the responsible person at 30 days, 15 days, and 7 days before the deadline.
 */
export async function deadlineReminderHandler(req: Request, res: Response) {
  try {
    if (!isAuthorizedSchedulerRequest(req)) {
      return res.status(403).json({ error: "cron-only" });
    }

    const now = new Date();

    // Get all active calendar events
    // Forecast context dates are historical/analytical, not report deadlines.
    const events = (await db.getCalendarEvents(undefined, false)).filter(
      event => event.sourceType !== "kpi_forecast_event"
    );
    const reminders: Array<{ event: string; daysLeft: number; recipient: string }> = [];
    let remindersUnconfirmed = 0;

    for (const event of events) {
      const deadline = event.nextDate || event.firstDate;
      if (!deadline) continue;

      const daysLeft = daysUntilDeadline(deadline, now);

      // Send reminders at 30, 15, and 7 days before
      if (isPlanReminderDay(daysLeft)) {
        const recipients: Array<{ email: string; name: string; userId: number | null }> = [];

        if (event.ownerId) {
          const owner = await db.getUserById(event.ownerId);
          if (owner?.accountStatus === "active" && owner.email) {
            recipients.push({ email: owner.email, name: owner.fullName || owner.name || owner.email, userId: owner.id });
          }
        }

        if ((event.sourceType === "monitoring_plan" || event.sourceType === "monitoring_plan_apa") && event.sourceId) {
          const plan = await db.getMonitoringPlanById(event.sourceId);
          if (plan?.supportEmail && !recipients.some(item => item.email.toLowerCase() === plan.supportEmail!.toLowerCase())) {
            recipients.push({ email: plan.supportEmail, name: plan.supportName || plan.supportCompany || plan.supportEmail, userId: null });
          }
        }

        if (event.sourceType === "apa_reporting_cycle" && event.sourceId) {
          const cycleRecipients = await db.getApaCycleRecipients(event.sourceId);
          for (const candidate of cycleRecipients) {
            if (candidate.email) {
              if (!recipients.some(item => item.email.toLowerCase() === candidate.email!.toLowerCase())) {
                recipients.push({ email: candidate.email, name: candidate.name, userId: null });
              }
              continue;
            }
            if (candidate.userId) {
              const owner = await db.getUserById(candidate.userId);
              if (owner?.accountStatus === "active" && owner.email && !recipients.some(item => item.email.toLowerCase() === owner.email!.toLowerCase())) {
                recipients.push({ email: owner.email, name: owner.fullName || owner.name || candidate.name, userId: owner.id });
              }
            }
          }
        }

        for (const recipient of recipients) {
          const claimed = await db.claimCalendarReminder({
            eventId: event.id,
            deadlineDate: deadline,
            reminderDays: daysLeft,
            recipientUserId: recipient.userId,
            recipientEmail: recipient.email,
          });
          if (!claimed) continue;
          try {
            const sent = await sendDeadlineReminderEmail({
              to: recipient.email,
              recipientName: recipient.name,
              eventName: event.name,
              daysLeft,
              deadlineDate: new Date(deadline).toLocaleDateString("pt-PT"),
              projectId: event.projectId,
              category: event.category,
            });
            if (sent) reminders.push({ event: event.name, daysLeft, recipient: recipient.email });
            else remindersUnconfirmed++;
          } catch (emailErr) {
            remindersUnconfirmed++;
            console.error("[Deadline Reminder] Email outcome unconfirmed; automatic replay suppressed.");
          }
        }
      }
    }

    // Notify owner with summary of urgent deadlines (7 days or less)
    const urgentEvents = events.filter((e) => {
      const dl = e.nextDate || e.firstDate;
      if (!dl) return false;
      const days = daysUntilDeadline(dl, now);
      return days > 0 && days <= 7;
    });

    let summaryStatus: SummaryStatus | "not_needed" = "not_needed";
    if (urgentEvents.length > 0) {
      summaryStatus = await sendSummaryOnce(summaryPeriodKeys(now).urgent, () => sendOperationalSummaryEmail({
        title: `${urgentEvents.length} prazo(s) a vencer em 7 dias ou menos`,
        content: urgentEvents.map((e) => {
          const dl = e.nextDate || e.firstDate;
          const days = daysUntilDeadline(dl!, now);
          return `• ${e.name} — ${days} dia(s) (${new Date(dl!).toLocaleDateString("pt-PT")})`;
        }).join("\n"),
      }));
    }

    return res.status(summaryStatus === "unconfirmed" || remindersUnconfirmed > 0 ? 503 : 200).json({
      ok: summaryStatus !== "unconfirmed" && remindersUnconfirmed === 0,
      date: now.toISOString(),
      remindersSent: reminders.length,
      remindersUnconfirmed,
      summaryStatus,
      urgentDeadlines: urgentEvents.length,
    });
  } catch (error: any) {
    console.error("[Deadline Reminder] Execution failed.");
    return res.status(500).json({ error: "reminder_failed" });
  }
}

/**
 * Weekly reminder handler - called by Heartbeat cron every Monday at 09:00 UTC.
 * Checks which companies have NOT submitted their weekly form and notifies the owner.
 */
export async function weeklyReminderHandler(req: Request, res: Response) {
  try {
    if (!isAuthorizedSchedulerRequest(req)) {
      return res.status(403).json({ error: "cron-only" });
    }

    // Get current week info
    const now = new Date();
    const period = summaryPeriodKeys(now);
    const weekNumber = period.week;
    const weekYear = period.year;

    // Get all active companies
    const companies = await db.getAllCompanies();
    const activeCompanies = companies.filter((c) => c.active === 1);

    // Check which have submitted this week
    const pendingCompanies: string[] = [];
    for (const company of activeCompanies) {
      const submission = await db.getSubmissionForWeek(company.id, weekNumber, weekYear);
      if (!submission || !["submitted", "reviewed", "approved"].includes(submission.status)) {
        pendingCompanies.push(company.name);
      }
    }

    let summaryStatus: SummaryStatus | "not_needed" = "not_needed";
    if (pendingCompanies.length > 0) {
      // Notify owner about pending submissions
      summaryStatus = await sendSummaryOnce(period.weekly, () => sendOperationalSummaryEmail({
        title: `Fichas Ambientais Pendentes - Semana ${weekNumber}/${weekYear}`,
        content: `As seguintes empresas ainda não submeteram a ficha semanal:\n\n${pendingCompanies.map((c) => `• ${c}`).join("\n")}\n\nTotal: ${pendingCompanies.length} empresa(s) pendente(s) de ${activeCompanies.length} ativa(s).`,
      }));
    }

    return res.status(summaryStatus === "unconfirmed" ? 503 : 200).json({
      ok: summaryStatus !== "unconfirmed",
      weekNumber,
      weekYear,
      totalActive: activeCompanies.length,
      pending: pendingCompanies.length,
      summaryStatus,
    });
  } catch (error: any) {
    console.error("[Scheduled Reminder] Execution failed.");
    return res.status(500).json({
      error: "reminder_failed",
      timestamp: new Date().toISOString(),
    });
  }
}
