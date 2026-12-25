import * as cheerio from "cheerio";
import prisma from "../../config/prisma.js";
import { env } from "../../config/env.js";
import {
    cleanTrackingParams,
    extractSkills,
    inferTypeAndBatch,
    isSeniorOrExcludedRole,
    normalizeCompensation,
} from "./email-parser.service.js";
import { getRemainingDailyJobSlots } from "./daily-quota.util.js";

// All slugs verified live (HTTP 200 JSON)
export const ATS_SOURCES = [
    // Greenhouse
    { provider: "greenhouse", slug: "stripe", company: "Stripe" },
    { provider: "greenhouse", slug: "datadog", company: "Datadog" },
    { provider: "greenhouse", slug: "coinbase", company: "Coinbase" },
    { provider: "greenhouse", slug: "figma", company: "Figma" },
    { provider: "greenhouse", slug: "groww", company: "Groww" },
    { provider: "greenhouse", slug: "elastic", company: "Elastic" },
    { provider: "greenhouse", slug: "mongodb", company: "MongoDB" },
    { provider: "greenhouse", slug: "twilio", company: "Twilio" },
    { provider: "greenhouse", slug: "cloudflare", company: "Cloudflare" },
    { provider: "greenhouse", slug: "gitlab", company: "GitLab" },
    { provider: "greenhouse", slug: "rubrik", company: "Rubrik" },
    { provider: "greenhouse", slug: "zscaler", company: "Zscaler" },
    // Lever
    { provider: "lever", slug: "cred", company: "CRED" },
    { provider: "lever", slug: "meesho", company: "Meesho" },
    { provider: "lever", slug: "zeta", company: "Zeta" },
    { provider: "lever", slug: "hevo", company: "Hevo Data" },
    { provider: "lever", slug: "fampay", company: "FamPay" },
    { provider: "lever", slug: "paytm", company: "Paytm" },
    // Ashby
    { provider: "ashby", slug: "linear", company: "Linear" },
    { provider: "ashby", slug: "notion", company: "Notion" },
    { provider: "ashby", slug: "supabase", company: "Supabase" },
    { provider: "ashby", slug: "replit", company: "Replit" },
    { provider: "ashby", slug: "openai", company: "OpenAI" },
    { provider: "ashby", slug: "render", company: "Render" },
    { provider: "ashby", slug: "sentry", company: "Sentry" },
    { provider: "ashby", slug: "langchain", company: "LangChain" },
    { provider: "ashby", slug: "posthog", company: "PostHog" },
];

const INDIA_LOC_RE = /\b(india|bengaluru|bangalore|noida|gurgaon|gurugram|delhi|ncr|hyderabad|pune|mumbai|chennai|kolkata|ahmedabad|jaipur|kochi|indore|remote\s*[-–,]?\s*india|anywhere\s+in\s+the\s+world|global\s+remote)\b/i;
const REMOTE_RE = /\bremote\b/i;
const NON_INDIA_LOCK_RE = /\b(united states|usa|\bu\.s\.?\b|\bus\b\s*[-–(]|canada|united kingdom|\buk\b|london|germany|berlin|france|paris|ireland|dublin|spain|poland|brazil|mexico|australia|new zealand|japan|singapore|emea|amer|latam|north america|europe|san francisco|foster city|new york|seattle|austin|boston|chicago|los angeles|mountain view|palo alto|sunnyvale|\bca\b|\bny\b|\bapac\b|remote\s*[-–(]\s*(?:us|usa|uk|eu|emea|amer|canada|na|apac))\b/i;
const TECH_ROLE_RE = /\b(software|engineer|developer|sde|swe|backend|front[\s-]*end|full[\s-]*stack|web|mobile|android|ios|data\s*(?:engineer|scientist|analyst)|machine\s*learning|\bml\b|\bai\b|cloud|devops|sre|platform|security|systems?|qa|sdet|test\s*engineer|research\s*engineer)\b/i;
const NON_TECH_RE = /\b(account\s*executive|sales|recruiter|recruiting|talent\s*acquisition|marketing|legal|counsel|finance|accounting|hr\b|human\s*resources|people\s*ops|people\s*operations|people\s*partner|customer\s*support|customer\s*success|support\s*engineer|payroll|tax|audit|procurement|workplace|facilities|executive\s*assistant|content\s*writer|copywriter|partnerships|business\s*development|business\s*growth|field\s*ops|city\s*head|store\s*manager|operations\s*executive|logistics|fleet|warehouse|collections|product\s*management)\b/i;
const SENIOR_LEVEL_RE = /\b(lead|manager|director|vp|principal|staff|architect|senior|sr\.?|head\s*of|\b(?:iii|iv|3|4|5)\b)\b/i;
const EARLY_CAREER_RE = /\b(intern|internship|new\s*grad|graduate|fresher|trainee|apprentice|entry[\s-]*level|junior|jr\.?|sde\s*[-–]?\s*(?:1|i)\b|swe\s*[-–]?\s*(?:1|i)\b|engineer\s*[-–]?\s*(?:1|i)\b|associate\s*(?:software|product|data|engineer|analyst)|university\s*grad|campus|2025|2026|2027|0\s*[-–to]+\s*[12]\s*(?:yr|year))/i;

const FETCH_TIMEOUT_MS = 10000;
const CONCURRENCY = 4;
const MAX_NEW_PER_BOARD = 3;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

let isAtsSyncRunning = false;
let atsSchedulerHandle = null;

function decodeEntities(str = "") {
    return String(str)
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&apos;/g, "'")
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&");
}

function htmlToReadableText(rawHtml = "") {
    if (!rawHtml) return "";
    // Greenhouse double-escapes HTML entities inside content
    const unescaped = decodeEntities(rawHtml);
    const $ = cheerio.load(unescaped);
    $("script, style").remove();
    $("br").replaceWith("\n");
    $("li").each((_, el) => {
        const t = $(el).text().replace(/\s+/g, " ").trim();
        $(el).replaceWith(`\n• ${t}`);
    });
    $("p, div, h1, h2, h3, h4, ul, ol").each((_, el) => {
        $(el).append("\n");
    });
    return $.text()
        .replace(/\r/g, "")
        .replace(/[ \t]+/g, " ")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
}

function extractHighlightsAndSummary(rawHtml = "", plainText = "") {
    const bullets = [];
    if (rawHtml) {
        const $ = cheerio.load(decodeEntities(rawHtml));
        $("li").each((_, el) => {
            if (bullets.length >= 6) return;
            const t = $(el).text().replace(/\s+/g, " ").trim();
            if (t.length >= 25 && t.length <= 220 && !/equal opportunity|accommodation|privacy|cookie/i.test(t)) {
                bullets.push(t);
            }
        });
    }

    if (bullets.length === 0 && plainText) {
        for (const line of plainText.split(/\r?\n/)) {
            if (bullets.length >= 6) break;
            const m = line.trim().match(/^(?:[•\-*]|·)\s+(.+)/);
            if (m && m[1].length >= 25 && m[1].length <= 220) {
                bullets.push(m[1].trim());
            }
        }
    }

    const paragraphs = plainText
        .split(/\n{2,}/)
        .map((p) => p.replace(/\s+/g, " ").trim())
        .filter(
            (p) =>
                p.length >= 50 &&
                !p.startsWith("•") &&
                !/^(who we are|about (?:us|the team|this role)|what you.?ll do|responsibilities|requirements|qualifications|minimum qualifications)\b:?$/i.test(p) &&
                !/equal opportunity|protected veteran|disability|cookie notice|applicant privacy/i.test(p),
        );

    const summaryRaw = paragraphs.slice(0, 2).join(" ");
    const summary = summaryRaw
        ? summaryRaw.length > 320
            ? `${summaryRaw.slice(0, 317).trim()}...`
            : summaryRaw
        : null;

    return {
        summary,
        highlights: bullets,
        description: plainText ? plainText.slice(0, 3500) : null,
    };
}

function inferWorkMode(location = "", text = "") {
    const loc = String(location);
    if (/\bhybrid\b/i.test(loc)) return "Hybrid";
    if (/\bremote\b/i.test(loc)) return "Remote";
    if (/\bhybrid\b/i.test(text.slice(0, 800))) return "Hybrid";
    if (/\b(in[\s-]*person|on[\s-]*site|in[\s-]*office)\b/i.test(loc)) return "In-office";
    return loc && !/remote/i.test(loc) ? "In-office" : null;
}

function inferExperience(role = "", text = "") {
    if (/\b(intern|internship|winter intern|summer intern|trainee|apprentice)\b/i.test(role)) {
        return "Internship";
    }
    const range = text.match(/\b(\d+)\s*(?:[-–to]+|\+)\s*(\d+)?\s*(?:years?|yrs?)\b/i);
    if (range) {
        const lo = Number(range[1]);
        const hi = range[2] ? Number(range[2]) : null;
        if (lo <= 5) {
            return hi ? `${lo}–${hi} yrs` : `${lo}+ yrs`;
        }
    }
    if (/\b(new\s*grad|fresher|entry[\s-]*level|graduate)\b/i.test(`${role} ${text.slice(0, 500)}`)) {
        return "0–1 yr";
    }
    return "Early Career";
}

function extractCompFromText(existing = "", text = "") {
    if (existing && existing !== "Not Disclosed") return normalizeCompensation(existing);
    const inr = text.match(/₹\s*[\d,]+(?:\s*[-–to]+\s*₹?\s*[\d,]+)?\s*(?:LPA|lpa|lakhs?|\/\s*month|per\s*month|a\s*year|per\s*year)/i);
    if (inr) return normalizeCompensation(inr[0]);
    const usd = text.match(/\$\s*\d{2,3}[,\d]*\s*k?\s*[-–to]+\s*\$?\s*\d{2,3}[,\d]*\s*k?(?:\s*(?:USD|per\s*year|annually|\/\s*yr))?/i);
    if (usd) return usd[0].replace(/\s+/g, " ").trim().slice(0, 60);
    return "See posting";
}

function isIndiaEligible(location = "", role = "") {
    const loc = String(location || "");
    const hay = `${loc} ${role}`;
    if (INDIA_LOC_RE.test(loc)) return true;
    if (REMOTE_RE.test(loc) && !NON_INDIA_LOCK_RE.test(hay)) return true;
    return false;
}

function isStudentRelevantTechRole(role = "", text = "", requireEarlySignal = true) {
    if (!role) return false;
    if (NON_TECH_RE.test(role)) return false;
    if (!TECH_ROLE_RE.test(role)) return false;
    if (SENIOR_LEVEL_RE.test(role)) return false;
    if (isSeniorOrExcludedRole(role, text)) return false;
    if (requireEarlySignal && !EARLY_CAREER_RE.test(`${role} ${text.slice(0, 600)}`)) {
        return false;
    }
    return true;
}

function formatAshbyComp(comp) {
    if (!comp) return "Not Disclosed";
    const summary = comp.compensationTierSummary || comp.summary;
    if (summary && typeof summary === "string") return normalizeCompensation(summary);
    return "Not Disclosed";
}

async function fetchJson(url) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
    try {
        const res = await fetch(url, {
            signal: ctrl.signal,
            headers: { "User-Agent": "JobsOnlyCampusBoard/1.0" },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return await res.json();
    } finally {
        clearTimeout(timer);
    }
}

export async function fetchBoardJobs(source) {
    const { provider, slug, company } = source;
    if (provider === "greenhouse") {
        const data = await fetchJson(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true`);
        return (data.jobs || []).map((j) => {
            const rawHtml = j.content || "";
            return {
                company,
                role: j.title || "",
                department: j.departments?.[0]?.name || null,
                location: j.location?.name || "",
                compensation: "Not Disclosed",
                applyUrl: j.absolute_url || "",
                portalSource: "Greenhouse",
                rawHtml,
                text: htmlToReadableText(rawHtml),
            };
        });
    }

    if (provider === "lever") {
        const data = await fetchJson(`https://api.lever.co/v0/postings/${slug}?mode=json`);
        if (!Array.isArray(data)) return [];
        return data.map((j) => {
            const rawHtml = [j.description, ...(j.lists || []).map((l) => `<h3>${l.text}</h3><ul>${l.content}</ul>`)].filter(Boolean).join("\n");
            return {
                company,
                role: j.text || "",
                department: j.categories?.team || j.categories?.department || null,
                location: [j.categories?.location, j.workplaceType === "remote" ? "Remote" : null].filter(Boolean).join(" · "),
                compensation: "Not Disclosed",
                applyUrl: j.hostedUrl || j.applyUrl || "",
                portalSource: "Lever",
                rawHtml,
                text: j.descriptionPlain || htmlToReadableText(rawHtml),
            };
        });
    }

    if (provider === "ashby") {
        const data = await fetchJson(`https://api.ashbyhq.com/posting-api/job-board/${slug}?includeCompensation=true`);
        return (data.jobs || []).map((j) => {
            const rawHtml = j.descriptionHtml || "";
            return {
                company,
                role: j.title || "",
                department: j.department || j.team || null,
                location: [j.location, j.isRemote ? "Remote" : null].filter(Boolean).join(" · "),
                compensation: formatAshbyComp(j.compensation),
                applyUrl: j.jobUrl || "",
                portalSource: "Ashby",
                rawHtml,
                text: j.descriptionPlain || htmlToReadableText(rawHtml),
            };
        });
    }

    return [];
}

export function toOffCampusPayload(item) {
    const cleanCompany = item.company.trim().slice(0, 120);
    const cleanRole = item.role.trim().slice(0, 120);
    const { type, batchEligible } = inferTypeAndBatch(cleanRole, item.text);
    const skills = extractSkills(`${cleanRole}\n${item.text}`);
    const rich = extractHighlightsAndSummary(item.rawHtml, item.text);

    return {
        company: cleanCompany,
        logoLetter: cleanCompany.replace(/[^a-zA-Z0-9]/g, "").slice(0, 2).toUpperCase() || "OC",
        role: cleanRole,
        type,
        compensation: extractCompFromText(item.compensation, item.text),
        location: (item.location || "India / Remote").trim().slice(0, 120),
        batchEligible,
        deadline: new Date(Date.now() + 30 * ONE_DAY_MS),
        requiredSkills: skills,
        portalSource: item.portalSource,
        applyUrl: cleanTrackingParams(item.applyUrl, item.portalSource),
        isHot: type === "INTERNSHIP",
        department: item.department ? String(item.department).trim().slice(0, 80) : null,
        workMode: inferWorkMode(item.location, item.text),
        experience: inferExperience(cleanRole, item.text),
        summary: rich.summary,
        highlights: rich.highlights,
        description: rich.description,
    };
}

/**
 * Syncs Greenhouse, Lever, and Ashby boards -> RawJobPosting -> OffCampusJob
 */
export async function syncAtsJobBoards({ maxPerBoard = MAX_NEW_PER_BOARD, requireEarlySignal = true } = {}) {
    if (isAtsSyncRunning) {
        return {
            ok: false,
            reason: "ATS_SYNC_ALREADY_RUNNING",
            message: "An ATS job sync is already in progress.",
        };
    }

    isAtsSyncRunning = true;
    const quota = await getRemainingDailyJobSlots();
    if (quota.remaining <= 0) {
        isAtsSyncRunning = false;
        return {
            ok: true,
            reason: "DAILY_QUOTA_REACHED",
            message: `Daily off-campus job limit (${quota.limit}/day) already reached. Resets at ${quota.resetsAtIst}.`,
            boardsScanned: 0,
            boardsFailed: 0,
            totalFetched: 0,
            matched: 0,
            jobsPublished: 0,
            duplicatesSkipped: 0,
            dailyQuota: quota,
            sampleAdded: [],
            errors: [],
        };
    }

    const summary = {
        ok: true,
        boardsScanned: 0,
        boardsFailed: 0,
        totalFetched: 0,
        matched: 0,
        jobsPublished: 0,
        duplicatesSkipped: 0,
        dailyQuota: quota,
        sampleAdded: [],
        errors: [],
    };

    let reservedSlots = 0;

    try {
        for (let i = 0; i < ATS_SOURCES.length; i += CONCURRENCY) {
            if (reservedSlots >= quota.remaining) {
                summary.reason = "DAILY_QUOTA_REACHED";
                break;
            }
            const batch = ATS_SOURCES.slice(i, i + CONCURRENCY);
            await Promise.all(
                batch.map(async (src) => {
                    summary.boardsScanned++;
                    try {
                        const rawJobs = await fetchBoardJobs(src);
                        summary.totalFetched += rawJobs.length;

                        const filtered = rawJobs.filter(
                            (j) =>
                                j.applyUrl &&
                                isIndiaEligible(j.location, j.role) &&
                                isStudentRelevantTechRole(j.role, j.text, requireEarlySignal),
                        );

                        filtered.sort((a, b) => {
                            const aScore = (/\bintern/i.test(a.role) ? 2 : 0) + (INDIA_LOC_RE.test(a.location) ? 1 : 0);
                            const bScore = (/\bintern/i.test(b.role) ? 2 : 0) + (INDIA_LOC_RE.test(b.location) ? 1 : 0);
                            return bScore - aScore;
                        });

                        summary.matched += filtered.length;
                        let addedHere = 0;

                        for (const item of filtered) {
                            if (addedHere >= maxPerBoard || reservedSlots >= quota.remaining) {
                                if (reservedSlots >= quota.remaining) summary.reason = "DAILY_QUOTA_REACHED";
                                break;
                            }
                            const payload = toOffCampusPayload(item);

                            const existing = await prisma.offCampusJob.findFirst({
                                where: {
                                    OR: [
                                        { applyUrl: payload.applyUrl },
                                        {
                                            company: { equals: payload.company, mode: "insensitive" },
                                            role: { equals: payload.role, mode: "insensitive" },
                                        },
                                    ],
                                },
                                select: { id: true },
                            });

                            if (existing) {
                                summary.duplicatesSkipped++;
                                continue;
                            }

                            // Synchronous slot reservation prevents parallel boards from exceeding the daily cap
                            if (reservedSlots >= quota.remaining) {
                                summary.reason = "DAILY_QUOTA_REACHED";
                                break;
                            }
                            reservedSlots++;

                            let created;
                            try {
                                const rawRow = await prisma.rawJobPosting.create({
                                    data: {
                                        source: payload.portalSource,
                                        rawPayload: {
                                            company: payload.company,
                                            role: payload.role,
                                            department: payload.department,
                                            location: payload.location,
                                            applyUrl: payload.applyUrl,
                                            slug: src.slug,
                                        },
                                        status: "PENDING",
                                    },
                                });

                                created = await prisma.offCampusJob.create({ data: payload });

                                await prisma.rawJobPosting.update({
                                    where: { id: rawRow.id },
                                    data: {
                                        status: "PROCESSED",
                                        publishedJobId: created.id,
                                        errorLog: null,
                                    },
                                });
                            } catch (insertErr) {
                                reservedSlots--;
                                throw insertErr;
                            }

                            addedHere++;
                            summary.jobsPublished++;
                            if (summary.sampleAdded.length < 15) {
                                summary.sampleAdded.push({
                                    company: created.company,
                                    role: created.role,
                                    type: created.type,
                                    location: created.location,
                                    source: created.portalSource,
                                });
                            }
                        }
                    } catch (err) {
                        summary.boardsFailed++;
                        summary.errors.push(`${src.company} (${src.provider}): ${err.message}`);
                    }
                }),
            );
        }
        summary.dailyQuota = {
            limit: quota.limit,
            usedToday: quota.usedToday + summary.jobsPublished,
            remaining: Math.max(0, quota.remaining - summary.jobsPublished),
            resetsAtIst: quota.resetsAtIst,
        };
        return summary;
    } finally {
        isAtsSyncRunning = false;
    }
}

export function startAtsSyncScheduler() {
    if (!env.ENABLE_ATS_CRON || atsSchedulerHandle) return;

    console.log(`[ATSSync] Scheduler active (${ATS_SOURCES.length} verified boards, every 24h).`);
    atsSchedulerHandle = setInterval(async () => {
        const res = await syncAtsJobBoards();
        if (res.ok) {
            console.log(
                `[ATSSync] Boards: ${res.boardsScanned}, Matched: ${res.matched}, Published: ${res.jobsPublished}, Dupes: ${res.duplicatesSkipped}`,
            );
        }
    }, ONE_DAY_MS);
}
