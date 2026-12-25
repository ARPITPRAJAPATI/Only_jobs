import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import prisma from "../../config/prisma.js";
import { env } from "../../config/env.js";
import {
    detectSource,
    isNoiseEmail,
    parseJobAlertEmail,
    resolveRedirectUrl,
    stripPersonalLines,
} from "./email-parser.service.js";
import { getRemainingDailyJobSlots } from "./daily-quota.util.js";

const SYNC_INTERVAL_MS = 30 * 60 * 1000; // Every 30 minutes
const MAX_EMAILS_PER_RUN = 30;

let isSyncRunning = false;
let schedulerHandle = null;

function isConfigured() {
    return Boolean(env.ALERT_GMAIL_USER && env.ALERT_GMAIL_APP_PASSWORD);
}

/**
 * Ingests unread alert emails from Gmail IMAP label -> RawJobPosting -> OffCampusJob
 */
export async function syncJobAlertEmails() {
    if (!isConfigured()) {
        return {
            ok: false,
            reason: "ALERT_GMAIL_NOT_CONFIGURED",
            message: "Set ALERT_GMAIL_USER and ALERT_GMAIL_APP_PASSWORD in backend/.env",
        };
    }

    if (isSyncRunning) {
        return {
            ok: false,
            reason: "SYNC_ALREADY_RUNNING",
            message: "A job email sync is already in progress.",
        };
    }

    isSyncRunning = true;
    const quota = await getRemainingDailyJobSlots();
    if (quota.remaining <= 0) {
        isSyncRunning = false;
        return {
            ok: true,
            reason: "DAILY_QUOTA_REACHED",
            message: `Daily off-campus job limit (${quota.limit}/day) already reached. Resets at ${quota.resetsAtIst}.`,
            emailsScanned: 0,
            emailsProcessed: 0,
            noiseSkipped: 0,
            jobsPublished: 0,
            duplicatesSkipped: 0,
            jobsFilteredOut: 0,
            dailyQuota: quota,
            errors: [],
        };
    }

    const summary = {
        ok: true,
        emailsScanned: 0,
        emailsProcessed: 0,
        noiseSkipped: 0,
        jobsPublished: 0,
        duplicatesSkipped: 0,
        jobsFilteredOut: 0,
        dailyQuota: quota,
        errors: [],
    };

    const client = new ImapFlow({
        host: "imap.gmail.com",
        port: 993,
        secure: true,
        logger: false,
        auth: {
            user: env.ALERT_GMAIL_USER,
            pass: env.ALERT_GMAIL_APP_PASSWORD,
        },
    });

    try {
        await client.connect();
        const lock = await client.getMailboxLock(env.ALERT_GMAIL_LABEL);

        try {
            const unseenUids = await client.search({ seen: false }, { uid: true });
            const targetUids = (unseenUids || []).slice(-MAX_EMAILS_PER_RUN);

            for (const uid of targetUids) {
                if (summary.jobsPublished >= quota.remaining) {
                    // Stop cleanly — keep remaining unread emails for tomorrow's IST quota
                    summary.reason = "DAILY_QUOTA_REACHED";
                    break;
                }
                summary.emailsScanned++;
                try {
                    // Check lightweight envelope FIRST so noise emails skip without downloading full body
                    const meta = await client.fetchOne(uid, { envelope: true }, { uid: true });
                    const envFrom = meta?.envelope?.from?.[0]?.address || "";
                    const envSubject = meta?.envelope?.subject || "";
                    const envSource = detectSource(envFrom, envSubject);

                    if (!envSource) {
                        continue;
                    }

                    if (isNoiseEmail(envFrom, envSubject)) {
                        await client.messageFlagsAdd(uid, ["\\Seen"], { uid: true });
                        summary.noiseSkipped++;
                        continue;
                    }

                    const msg = await client.fetchOne(uid, { source: true }, { uid: true });
                    if (!msg?.source) continue;

                    const parsedMail = await simpleParser(msg.source);
                    const from = parsedMail.from?.text || envFrom;
                    const subject = parsedMail.subject || envSubject;
                    const text = parsedMail.text || "";
                    const html = typeof parsedMail.html === "string" ? parsedMail.html : "";
                    const source = detectSource(from, subject) || envSource;

                    // Double-check noise against full parsed headers
                    if (isNoiseEmail(from, subject)) {
                        await client.messageFlagsAdd(uid, ["\\Seen"], { uid: true });
                        summary.noiseSkipped++;
                        continue;
                    }

                    // 1. Store sanitized raw payload in RawJobPosting staging table
                    const rawRow = await prisma.rawJobPosting.create({
                        data: {
                            source,
                            rawPayload: {
                                subject,
                                fromDomain: from.split("@")[1]?.replace(/[>\s].*$/, "") || source,
                                receivedAt: parsedMail.date?.toISOString() || new Date().toISOString(),
                                textPreview: stripPersonalLines(text).slice(0, 6000),
                            },
                            status: "PENDING",
                        },
                    });

                    // 2. Parse structured opportunities (zero-AI portal templates)
                    const result = parseJobAlertEmail({ source, subject, from, text, html });
                    summary.jobsFilteredOut += result.skipped.length;

                    let firstPublishedId = null;
                    let duplicatesForMail = 0;
                    let stoppedByQuota = false;

                    for (const candidate of result.jobs) {
                        if (summary.jobsPublished >= quota.remaining) {
                            stoppedByQuota = true;
                            summary.reason = "DAILY_QUOTA_REACHED";
                            break;
                        }
                        const cleanUrl = await resolveRedirectUrl(candidate.applyUrl, source);
                        const existing = await prisma.offCampusJob.findFirst({
                            where: {
                                OR: [
                                    { applyUrl: cleanUrl },
                                    {
                                        company: { equals: candidate.company, mode: "insensitive" },
                                        role: { equals: candidate.role, mode: "insensitive" },
                                    },
                                ],
                            },
                            select: { id: true },
                        });

                        if (existing) {
                            duplicatesForMail++;
                            summary.duplicatesSkipped++;
                            continue;
                        }

                        const created = await prisma.offCampusJob.create({
                            data: {
                                ...candidate,
                                applyUrl: cleanUrl,
                            },
                        });
                        if (!firstPublishedId) firstPublishedId = created.id;
                        summary.jobsPublished++;
                    }

                    // 3. Update RawJobPosting status cleanly
                    if (firstPublishedId || duplicatesForMail > 0) {
                        await prisma.rawJobPosting.update({
                            where: { id: rawRow.id },
                            data: {
                                status: "PROCESSED",
                                publishedJobId: firstPublishedId,
                                errorLog: firstPublishedId ? null : "All extracted jobs already existed (deduplicated)",
                            },
                        });
                    } else if (result.skipped.length > 0) {
                        await prisma.rawJobPosting.update({
                            where: { id: rawRow.id },
                            data: {
                                status: "REJECTED",
                                errorLog: `Filtered out: ${result.skipped.map((s) => s.reason).join(", ")}`,
                            },
                        });
                    } else {
                        await prisma.rawJobPosting.update({
                            where: { id: rawRow.id },
                            data: {
                                status: "FAILED",
                                errorLog: "No job entries matched email template (ready for AI fallback/manual review)",
                            },
                        });
                    }

                    // 4. Mark email as seen only if not cut short by daily quota
                    if (!stoppedByQuota) {
                        await client.messageFlagsAdd(uid, ["\\Seen"], { uid: true });
                    }
                    summary.emailsProcessed++;
                } catch (mailErr) {
                    summary.errors.push(`UID ${uid}: ${mailErr.message}`);
                    console.error(`[JobEmailSync] Failed UID ${uid}:`, mailErr.message);
                }
            }
        } finally {
            lock.release();
        }
    } catch (err) {
        console.error("[JobEmailSync Error]:", err.message);
        return {
            ok: false,
            reason: "IMAP_SYNC_ERROR",
            message: err.message,
            summary,
        };
    } finally {
        await client.logout().catch(() => {});
        isSyncRunning = false;
    }

    summary.dailyQuota = {
        limit: quota.limit,
        usedToday: quota.usedToday + summary.jobsPublished,
        remaining: Math.max(0, quota.remaining - summary.jobsPublished),
        resetsAtIst: quota.resetsAtIst,
    };
    return summary;
}

export function startJobEmailScheduler() {
    if (!env.ENABLE_JOB_EMAIL_CRON || !isConfigured()) {
        console.log("[JobEmailSync] Scheduler disabled (ALERT_GMAIL_USER / ALERT_GMAIL_APP_PASSWORD not set).");
        return;
    }

    if (schedulerHandle) return;

    console.log(`[JobEmailSync] Scheduler active (label: "${env.ALERT_GMAIL_LABEL}", every 30 min).`);
    schedulerHandle = setInterval(async () => {
        const res = await syncJobAlertEmails();
        if (res.ok) {
            console.log(
                `[JobEmailSync] Scanned: ${res.emailsScanned}, Published: ${res.jobsPublished}, Dupes: ${res.duplicatesSkipped}, Filtered: ${res.jobsFilteredOut}`,
            );
        }
    }, SYNC_INTERVAL_MS);
}
