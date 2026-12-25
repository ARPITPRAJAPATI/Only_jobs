import * as cheerio from "cheerio";

const KNOWN_SKILLS = [
    "JavaScript",
    "TypeScript",
    "React Native",
    "React",
    "Next.js",
    "Vue.js",
    "Angular",
    "Node.js",
    "Express",
    "NestJS",
    "Python",
    "Django",
    "Flask",
    "FastAPI",
    "Java",
    "Spring Boot",
    "Kotlin",
    "Swift",
    "Flutter",
    "C++",
    "Go",
    "Rust",
    "PHP",
    "Laravel",
    "Ruby",
    "SQL",
    "PostgreSQL",
    "MySQL",
    "MongoDB",
    "Redis",
    "Prisma",
    "GraphQL",
    "REST API",
    "Docker",
    "Kubernetes",
    "AWS",
    "Azure",
    "GCP",
    "Terraform",
    "CI/CD",
    "Linux",
    "Git",
    "HTML",
    "CSS",
    "Tailwind",
    "Bootstrap",
    "Firebase",
    "Supabase",
    "TensorFlow",
    "PyTorch",
    "Machine Learning",
    "Deep Learning",
    "NLP",
    "Data Analysis",
    "Data Science",
    "Pandas",
    "NumPy",
    "Power BI",
    "Tableau",
    "Excel",
    "Spark",
    "Kafka",
];

const IGNORED_URL_PATTERNS = [
    "unsubscribe",
    "pause",
    "edit-profile",
    "update-profile",
    "preferences",
    "privacy",
    "help",
    "terms",
    "feedback",
    "bad-match",
    "bad_match",
    "google.com/maps",
    "mailto:",
    "optout",
    "notification",
    "subscriptions",
];

const SENIOR_ROLE_RE = /\b(senior|sr\.?|staff|principal|architect|tech\s*lead|team\s*lead|engineering\s*manager|manager|director|vp|vice\s*president|head\s*of|founder)\b/i;
const JUNIOR_OVERRIDE_RE = /\b(intern|internship|trainee|apprentice|fresher|new\s*grad|graduate|entry[\s-]*level|junior|jr\.?|0\s*[-–to]+\s*[12]\s*(?:yr|year))/i;
const HIGH_EXP_RE = /\b([3-9]|1[0-9])\s*\+?\s*(?:years?|yrs?)\s*(?:of\s*)?(?:experience|exp)\b/i;
const UNPAID_RE = /\b(unpaid|no\s*stipend|volunteer(?:ing)?)\b/i;

const NOISE_FROM_RE = /(indeedapply@indeed\.com|career-interests-noreply@linkedin\.com)/i;
const NOISE_SUBJECT_RE = /(verification code|one-time password|\botp\b|confirm your email|welcome to|your job alert for .* is now active|job alert (?:created|updated)|indeed application:|your application was sent|successfully submitted your .* application|you.?re now open to work|reset your password|security alert|sign-in attempt|account security)/i;

export function isNoiseEmail(from = "", subject = "") {
    return NOISE_FROM_RE.test(String(from)) || NOISE_SUBJECT_RE.test(String(subject));
}

export function detectSource(from = "", subject = "") {
    const hay = `${from} ${subject}`.toLowerCase();
    if (hay.includes("indeed.com")) return "Indeed";
    if (hay.includes("linkedin.com")) return "LinkedIn";
    if (hay.includes("internshala.com")) return "Internshala";
    if (hay.includes("wellfound.com") || hay.includes("angel.co")) return "Wellfound";
    if (hay.includes("unstop.com") || hay.includes("dare2compete.com")) return "Unstop";
    return null;
}

export function stripPersonalLines(rawText = "") {
    return String(rawText)
        .split(/\r?\n/)
        .filter((line) => {
            const t = line.trim();
            if (!t) return true;
            if (/^hi\s+[a-z][a-z\s.]{0,40}[,!]/i.test(t)) return false;
            if (/intended only for you|do not forward|unsubscribe|pause these emails|update profile|edit profile|bad match|job criteria missing from your profile/i.test(t)) return false;
            if (/^©\s*20\d{2}\b/.test(t)) return false;
            return true;
        })
        .join("\n")
        .trim();
}

export function extractSkills(text = "") {
    const source = String(text);
    const matched = [];
    for (const skill of KNOWN_SKILLS) {
        const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        // Handle JS/C++/Next.js boundaries cleanly
        const pattern = /(?:^|[^a-zA-Z0-9])/.source + escaped + (/(?:$|[^a-zA-Z0-9])/.source);
        if (new RegExp(pattern, "i").test(source)) {
            if (skill === "React Native") {
                matched.push(skill);
            } else if (skill === "React" && matched.includes("React Native")) {
                continue;
            } else {
                matched.push(skill);
            }
        }
    }
    return matched.slice(0, 12);
}

export function isSeniorOrExcludedRole(role = "", text = "") {
    const roleStr = String(role);
    if (SENIOR_ROLE_RE.test(roleStr)) return true;
    // Allow if role clearly marks internship / fresher / 0-1 yr even when JD mentions senior mentors
    if (JUNIOR_OVERRIDE_RE.test(roleStr)) return false;
    if (HIGH_EXP_RE.test(String(text)) && !JUNIOR_OVERRIDE_RE.test(String(text))) {
        return true;
    }
    return false;
}

export function isUnpaid(compensation = "", text = "") {
    return UNPAID_RE.test(`${compensation} ${text}`);
}

export function normalizeCompensation(raw = "") {
    const clean = String(raw || "").replace(/\s+/g, " ").trim();
    if (!clean) return "Not Disclosed";

    // Annual INR like "₹1,45,000 - ₹3,50,000 a year" -> "₹1.45 - ₹3.5 LPA"
    const inrRange = clean.match(/₹\s*([\d,]+)\s*[-–to]+\s*₹?\s*([\d,]+)\s*(?:a\s*year|per\s*year|\/\s*year|p\.?a\.?|annum)?/i);
    if (inrRange) {
        const lo = Number(inrRange[1].replace(/,/g, ""));
        const hi = Number(inrRange[2].replace(/,/g, ""));
        if (lo >= 50000 && hi >= lo) {
            const fmt = (n) => (n / 100000).toFixed(2).replace(/\.?0+$/, "");
            return `₹${fmt(lo)} - ₹${fmt(hi)} LPA`;
        }
        if (lo > 0 && hi >= lo) {
            return `₹${lo.toLocaleString("en-IN")} - ₹${hi.toLocaleString("en-IN")}${/month/i.test(clean) ? "/month" : ""}`;
        }
    }

    // Monthly stipend like "₹15,000 /month" or "₹10,000 - ₹20,000 /month"
    const monthly = clean.match(/₹\s*[\d,]+(?:\s*[-–]\s*₹?\s*[\d,]+)?\s*(?:\/\s*month|per\s*month|a\s*month)/i);
    if (monthly) return monthly[0].replace(/\s+/g, " ").trim();

    return clean.slice(0, 60);
}

export function inferTypeAndBatch(role = "", text = "") {
    const hay = `${role} ${text}`;
    const isIntern = /\b(intern|internship|trainee|apprentice)\b/i.test(role);
    if (isIntern) {
        return {
            type: "INTERNSHIP",
            batchEligible: "2026, 2027",
        };
    }

    const expMatch = hay.match(/\b(0\s*[-–]\s*[12]|fresher|new\s*grad|entry[\s-]*level)\b/i);
    return {
        type: "FULL_TIME",
        batchEligible: expMatch ? "2025, 2026 (0–1 yr)" : "2025, 2026",
    };
}

function isIgnoredUrl(url = "") {
    const lower = String(url).toLowerCase();
    if (!lower.startsWith("http://") && !lower.startsWith("https://")) return true;
    return IGNORED_URL_PATTERNS.some((p) => lower.includes(p));
}

export function cleanTrackingParams(rawUrl = "", source = "") {
    try {
        const u = new URL(rawUrl);
        if (source === "LinkedIn" || u.hostname.endsWith("linkedin.com")) {
            const match = u.pathname.match(/\/jobs\/view\/[^/?#]+/);
            if (match) return `https://www.linkedin.com${match[0]}/`;
        }
        if (u.hostname.endsWith("indeed.com") && (u.pathname.includes("/viewjob") || u.pathname.includes("/rc/clk") || u.pathname.includes("/pagead/clk"))) {
            const jk = u.searchParams.get("jk");
            if (jk) return `https://in.indeed.com/viewjob?jk=${jk}`;
        }
        for (const key of [...u.searchParams.keys()]) {
            if (/^(utm_|trk|refid|trackingid|lipi|ebp|midtoken|mideid|tk|from|advn|xkcb)/i.test(key)) {
                u.searchParams.delete(key);
            }
        }
        return u.toString();
    } catch {
        return rawUrl;
    }
}

export async function resolveRedirectUrl(rawUrl, source = "", timeoutMs = 5000) {
    if (!rawUrl || isIgnoredUrl(rawUrl)) return rawUrl;
    let current = rawUrl;

    // Only follow redirect trackers like cts.indeed.com (never sends cookies or auth headers)
    if (!current.includes("cts.indeed.com") && !current.includes("lnkd.in")) {
        return cleanTrackingParams(current, source);
    }

    for (let hop = 0; hop < 4; hop++) {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), timeoutMs);
        try {
            const res = await fetch(current, {
                method: "GET",
                redirect: "manual",
                signal: ctrl.signal,
                headers: { "User-Agent": "Mozilla/5.0 (compatible; JobsOnlySync/1.0)" },
            });
            const loc = res.headers.get("location");
            if (!loc) break;
            const nextUrl = new URL(loc, current).toString();
            if (!nextUrl.startsWith("http://") && !nextUrl.startsWith("https://")) break;
            current = nextUrl;
            if (current.includes("/viewjob?jk=")) break;
        } catch {
            break;
        } finally {
            clearTimeout(timer);
        }
    }

    return cleanTrackingParams(current, source);
}

function buildJob({ company, role, location, compensation, applyUrl, portalSource, text }) {
    const cleanCompany = String(company || "").replace(/\s+/g, " ").trim().slice(0, 120);
    const cleanRole = String(role || "").replace(/\s+/g, " ").trim().slice(0, 120);
    if (!cleanCompany || !cleanRole || !applyUrl || isIgnoredUrl(applyUrl)) return null;

    const comp = normalizeCompensation(compensation);
    const { type, batchEligible } = inferTypeAndBatch(cleanRole, text);
    const skills = extractSkills(`${cleanRole}\n${text || ""}`);

    return {
        company: cleanCompany,
        logoLetter: cleanCompany.replace(/[^a-zA-Z0-9]/g, "").slice(0, 2).toUpperCase() || "OC",
        role: cleanRole,
        type,
        compensation: comp,
        location: String(location || "India / Remote").replace(/\s+/g, " ").trim().slice(0, 120),
        batchEligible,
        deadline: new Date(Date.now() + 21 * 86_400_000),
        requiredSkills: skills,
        portalSource,
        applyUrl: cleanTrackingParams(applyUrl, portalSource),
        isHot: false,
    };
}

function parseMarkdownOrTextLink(text = "", labelRe) {
    const md = text.match(new RegExp(`\\[(?:${labelRe})\\]\\((https?:\\/\\/[^)\\s]+)\\)`, "i"));
    return md ? md[1] : null;
}

function extractTextBetween(text, startRe, endRe) {
    const m = text.match(startRe);
    if (!m) return "";
    const after = text.slice(m.index + m[0].length);
    if (!endRe) return after.trim();
    const end = after.match(endRe);
    return (end ? after.slice(0, end.index) : after).trim();
}

export function parseIndeedEmail({ subject = "", text = "", html = "" }) {
    const jobs = [];
    const skipped = [];
    const cleanText = stripPersonalLines(text || (html ? cheerio.load(html).text() : ""));

    // Extract "View job" / "Learn more" URL from HTML or markdown text
    let viewJobUrl = parseMarkdownOrTextLink(cleanText, "View job|Learn more");
    if (!viewJobUrl && html) {
        const $ = cheerio.load(html);
        $("a[href]").each((_, el) => {
            if (viewJobUrl) return;
            const href = $(el).attr("href") || "";
            const anchorText = $(el).text().replace(/\s+/g, " ").trim();
            if (/^(view job|learn more)$/i.test(anchorText) && !isIgnoredUrl(href)) {
                viewJobUrl = href;
            }
        });
    }

    // Format 1: Single-job match email — Subject: "Full Stack Developer @ DCORE HOST"
    const subjMatch = subject.match(/^\s*(.+?)\s*@\s*(.+?)\s*$/);
    if (subjMatch) {
        const role = subjMatch[1].trim();
        const company = subjMatch[2].trim();
        const afterCompany = extractTextBetween(
            cleanText,
            new RegExp(company.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"),
            /Responsive employer|Hiring multiple|Salary|Job types|Work setting|Job description|Do you want to get more jobs/i,
        );
        const locationLine = afterCompany
            .split(/\r?\n/)
            .map((l) => l.trim())
            .find((l) => l && l.length <= 80 && !l.startsWith("[") && !/^hi\s/i.test(l));

        const salaryBlock = extractTextBetween(
            cleanText,
            /\bSalary\b/i,
            /\b(Job types?|Work setting|Benefit|Job criteria|Job description)\b/i,
        );
        const salary = salaryBlock.split(/\r?\n/).map((l) => l.trim()).find(Boolean) || "";

        const workSetting = extractTextBetween(
            cleanText,
            /\bWork setting\b/i,
            /\b(Job criteria|Benefit|Job description|Do you want)\b/i,
        ).split(/\r?\n/).map((l) => l.trim()).find(Boolean);

        const location = [locationLine || "India", workSetting && !/in-person/i.test(workSetting) ? workSetting : null]
            .filter(Boolean)
            .join(" · ");

        const job = buildJob({
            company,
            role,
            location,
            compensation: salary,
            applyUrl: viewJobUrl,
            portalSource: "Indeed",
            text: cleanText,
        });

        if (job) {
            if (isSeniorOrExcludedRole(job.role, cleanText)) {
                skipped.push({ role: job.role, company: job.company, reason: "SENIOR_OR_EXPERIENCED" });
            } else if (isUnpaid(job.compensation, cleanText)) {
                skipped.push({ role: job.role, company: job.company, reason: "UNPAID" });
            } else {
                jobs.push(job);
            }
        }
        return { jobs, skipped };
    }

    // Format 2: Multi-job Indeed digest HTML fallback
    if (html) {
        const $ = cheerio.load(html);
        const seen = new Set();
        $("a[href]").each((_, el) => {
            const href = $(el).attr("href") || "";
            const title = $(el).text().replace(/\s+/g, " ").trim();
            if (isIgnoredUrl(href) || seen.has(href)) return;
            if (!href.includes("viewjob") && !href.includes("cts.indeed.com")) return;
            if (title.length < 4 || title.length > 90) return;
            if (/^(view job|learn more|apply now|see all jobs|yes|no|indeed)$/i.test(title)) return;

            const containerText = $(el).closest("td, div, li").text().replace(/\s+/g, " ").trim();
            const salaryMatch = containerText.match(/₹\s*[\d,]+(?:\s*[-–]\s*₹?\s*[\d,]+)?(?:\s*(?:a year|a month|\/\s*month|per month))?/i);
            const parts = containerText.split(/\s+-\s+|\n/).map((p) => p.trim()).filter(Boolean);
            const company = parts.find((p) => p !== title && p.length >= 2 && p.length <= 60) || "Indeed Employer";

            seen.add(href);
            const job = buildJob({
                company,
                role: title,
                location: "India",
                compensation: salaryMatch?.[0] || "",
                applyUrl: href,
                portalSource: "Indeed",
                text: containerText,
            });
            if (!job) return;
            if (isSeniorOrExcludedRole(job.role, containerText)) {
                skipped.push({ role: job.role, company: job.company, reason: "SENIOR_OR_EXPERIENCED" });
            } else if (isUnpaid(job.compensation, containerText)) {
                skipped.push({ role: job.role, company: job.company, reason: "UNPAID" });
            } else {
                jobs.push(job);
            }
        });
    }

    return { jobs, skipped };
}

function parseAnchorCards({ html, source, hrefMatch, defaultLocation = "India" }) {
    const jobs = [];
    const skipped = [];
    if (!html) return { jobs, skipped };

    const $ = cheerio.load(html);
    const seen = new Set();

    $("a[href]").each((_, el) => {
        const href = $(el).attr("href") || "";
        if (isIgnoredUrl(href) || !hrefMatch(href)) return;

        const cleanUrl = cleanTrackingParams(href, source);
        if (seen.has(cleanUrl)) return;

        const rawTitle = $(el).text().replace(/\s+/g, " ").trim();
        if (rawTitle.length < 3 || rawTitle.length > 100) return;
        if (/^(view job|apply|apply now|see job|see all|learn more|view details|open)$/i.test(rawTitle)) return;

        const cardText = stripPersonalLines($(el).closest("table, tr, td, li, div").text()).replace(/\s+/g, " ").trim();
        const salaryMatch = cardText.match(/₹\s*[\d,]+(?:\s*[-–]\s*₹?\s*[\d,]+)?(?:\s*(?:\/\s*month|per\s*month|a\s*month|LPA|a\s*year))?/i);

        // Best-effort company & location extraction from card text following the title
        const afterTitle = cardText.includes(rawTitle) ? cardText.slice(cardText.indexOf(rawTitle) + rawTitle.length).trim() : cardText;
        const segments = afterTitle.split(/[·•|,\n]/).map((s) => s.trim()).filter((s) => s.length >= 2 && s.length <= 70);
        const company = segments[0] || `${source} Company`;
        const location = segments.find((s) => /(india|remote|work from home|bengaluru|bangalore|noida|gurgaon|gurugram|delhi|hyderabad|pune|mumbai|chennai)/i.test(s)) || defaultLocation;

        seen.add(cleanUrl);
        const job = buildJob({
            company,
            role: rawTitle,
            location,
            compensation: salaryMatch?.[0] || "",
            applyUrl: cleanUrl,
            portalSource: source,
            text: cardText,
        });
        if (!job) return;

        if (isSeniorOrExcludedRole(job.role, cardText)) {
            skipped.push({ role: job.role, company: job.company, reason: "SENIOR_OR_EXPERIENCED" });
        } else if (isUnpaid(job.compensation, cardText)) {
            skipped.push({ role: job.role, company: job.company, reason: "UNPAID" });
        } else {
            jobs.push(job);
        }
    });

    return { jobs, skipped };
}

export function parseJobAlertEmail({ source, subject = "", from = "", text = "", html = "" }) {
    const resolvedSource = source || detectSource(from, subject);
    if (!resolvedSource) {
        return { source: null, jobs: [], skipped: [] };
    }

    if (resolvedSource === "Indeed") {
        return { source: resolvedSource, ...parseIndeedEmail({ subject, text, html }) };
    }
    if (resolvedSource === "LinkedIn") {
        return {
            source: resolvedSource,
            ...parseAnchorCards({
                html,
                source: "LinkedIn",
                hrefMatch: (h) => /linkedin\.com\/(?:comm\/)?jobs\/view\//i.test(h),
                defaultLocation: "India",
            }),
        };
    }
    if (resolvedSource === "Internshala") {
        return {
            source: resolvedSource,
            ...parseAnchorCards({
                html,
                source: "Internshala",
                hrefMatch: (h) => /internshala\.com\/(?:internship|job)\/detail\//i.test(h),
                defaultLocation: "India / Work from home",
            }),
        };
    }
    if (resolvedSource === "Wellfound") {
        return {
            source: resolvedSource,
            ...parseAnchorCards({
                html,
                source: "Wellfound",
                hrefMatch: (h) => /wellfound\.com\/(?:jobs|l)\//i.test(h),
                defaultLocation: "India / Remote",
            }),
        };
    }
    if (resolvedSource === "Unstop") {
        return {
            source: resolvedSource,
            ...parseAnchorCards({
                html,
                source: "Unstop",
                hrefMatch: (h) => /unstop\.com\/(?:internships|jobs)\//i.test(h),
                defaultLocation: "India",
            }),
        };
    }

    return { source: resolvedSource, jobs: [], skipped: [] };
}
