import prisma from "../../config/prisma.js";
import { env } from "../../config/env.js";
import {
    extractCodeforcesHandle,
    extractGitHubUsername,
    extractLeetCodeUsername,
} from "../utils/handle-parser.util.js";
import { fetchGitHubStatsBatch } from "./extractors/github.extractor.js";
import { fetchLeetCodeStats } from "./extractors/leetcode.extractor.js";
import {
    fetchCodeforcesInfoBatch,
    fetchCodeforcesSolvedCount,
} from "./extractors/codeforces.extractor.js";

const GITHUB_BATCH_SIZE = 20;
const CODEFORCES_BATCH_SIZE = 50;
const MAX_CONSECUTIVE_BLOCKS = 4;

const workers = {
    github: false,
    leetcode: false,
    codeforces: false,
};

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function jitter(maxMs = 400) {
    return Math.floor(Math.random() * maxMs);
}

function isPastCutoff(stopAtMs) {
    return typeof stopAtMs === "number" && Date.now() >= stopAtMs;
}

/**
 * Computes next 7:30 AM IST timestamp in epoch milliseconds.
 * Used as the hard cutoff for the 12:00 AM – 8:00 AM IST nightly sync window.
 */
export function getNextCutoffTimestampIst(hourIst = 7, minuteIst = 30) {
    const now = new Date();
    const istNow = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
    const target = new Date(istNow);
    target.setHours(hourIst, minuteIst, 0, 0);
    if (target.getTime() <= istNow.getTime()) {
        target.setDate(target.getDate() + 1);
    }
    const diffMs = target.getTime() - istNow.getTime();
    return now.getTime() + diffMs;
}

/**
 * Queues ONLY the platforms whose URLs were passed in (changed or newly added).
 * Never calls external APIs inside the HTTP request lifecycle.
 */
export async function enqueueStudentPlatforms(studentId, urls = {}) {
    const updateData = {};
    const createData = { studentId };
    const queued = {};

    if ("githubUrl" in urls) {
        const raw = urls.githubUrl;
        if (!raw) {
            updateData.githubUsername = null;
            updateData.githubStatus = "IDLE";
            updateData.githubError = null;
            queued.github = "IDLE";
        } else {
            const username = extractGitHubUsername(raw);
            updateData.githubUsername = username;
            updateData.githubStatus = username ? "PENDING" : "FAILED";
            updateData.githubError = username ? null : "Invalid GitHub URL or username";
            queued.github = updateData.githubStatus;
        }
        createData.githubUsername = updateData.githubUsername;
        createData.githubStatus = updateData.githubStatus;
        createData.githubError = updateData.githubError;
    }

    if ("leetcodeUrl" in urls) {
        const raw = urls.leetcodeUrl;
        if (!raw) {
            updateData.leetcodeUsername = null;
            updateData.leetcodeStatus = "IDLE";
            updateData.leetcodeError = null;
            queued.leetcode = "IDLE";
        } else {
            const username = extractLeetCodeUsername(raw);
            updateData.leetcodeUsername = username;
            updateData.leetcodeStatus = username ? "PENDING" : "FAILED";
            updateData.leetcodeError = username ? null : "Invalid LeetCode URL or username";
            queued.leetcode = updateData.leetcodeStatus;
        }
        createData.leetcodeUsername = updateData.leetcodeUsername;
        createData.leetcodeStatus = updateData.leetcodeStatus;
        createData.leetcodeError = updateData.leetcodeError;
    }

    if ("codeforcesUrl" in urls) {
        const raw = urls.codeforcesUrl;
        if (!raw) {
            updateData.codeforcesUsername = null;
            updateData.codeforcesStatus = "IDLE";
            updateData.codeforcesError = null;
            queued.codeforces = "IDLE";
        } else {
            const handle = extractCodeforcesHandle(raw);
            updateData.codeforcesUsername = handle;
            updateData.codeforcesStatus = handle ? "PENDING" : "FAILED";
            updateData.codeforcesError = handle ? null : "Invalid Codeforces URL or handle";
            queued.codeforces = updateData.codeforcesStatus;
        }
        createData.codeforcesUsername = updateData.codeforcesUsername;
        createData.codeforcesStatus = updateData.codeforcesStatus;
        createData.codeforcesError = updateData.codeforcesError;
    }

    if (Object.keys(updateData).length === 0) {
        return queued;
    }

    await prisma.studentStats.upsert({
        where: { studentId },
        create: createData,
        update: updateData,
    });

    // Fire-and-forget worker wakeups (guarded by single-instance flags)
    if (queued.github === "PENDING") wakeGitHubWorker();
    if (queued.leetcode === "PENDING") wakeLeetCodeWorker();
    if (queued.codeforces === "PENDING") wakeCodeforcesWorker();

    return queued;
}

// ============================================================================
// 1. GITHUB WORKER (Official GraphQL API, batched 20 users/call + rateLimit)
// ============================================================================
export function wakeGitHubWorker(stopAtMs = null) {
    if (workers.github) return;
    if (!env.GITHUB_TOKEN) {
        console.warn("[Leaderboard Sync] GITHUB_TOKEN missing — GitHub sync skipped until configured.");
        return;
    }

    workers.github = true;
    drainGitHubQueue(stopAtMs)
        .catch((err) => console.error("[GitHub Worker Fatal]:", err.message))
        .finally(() => {
            workers.github = false;
        });
}

async function drainGitHubQueue(stopAtMs) {
    let okCount = 0;
    let failCount = 0;
    const startedAt = Date.now();

    while (!isPastCutoff(stopAtMs)) {
        const rows = await prisma.studentStats.findMany({
            where: {
                githubStatus: "PENDING",
                githubUsername: { not: null },
            },
            orderBy: [{ githubLastSyncedAt: { sort: "asc", nulls: "first" } }],
            take: GITHUB_BATCH_SIZE,
            select: { id: true, githubUsername: true },
        });

        if (rows.length === 0) break;

        const uniqueUsernames = [...new Set(rows.map((r) => r.githubUsername))];

        let batchResponse;
        try {
            batchResponse = await fetchGitHubStatsBatch(uniqueUsernames);
        } catch (err) {
            if (err.code === "MISSING_TOKEN" || err.status === 401) {
                console.error("[GitHub Worker] Stopped:", err.message);
                break;
            }
            console.warn("[GitHub Worker] Batch error, backing off 60s:", err.message);
            await sleep(60_000);
            continue;
        }

        const { results, errors, rateLimit } = batchResponse;

        for (const row of rows) {
            const key = row.githubUsername.toLowerCase();
            if (results.has(key)) {
                const s = results.get(key);
                await prisma.studentStats.update({
                    where: { id: row.id },
                    data: {
                        githubUsername: s.username,
                        githubContributions: s.totalContributions,
                        githubCommits: s.commits,
                        githubPrs: s.pullRequests,
                        githubIssues: s.issues,
                        githubRepos: s.publicRepos,
                        githubFollowers: s.followers,
                        githubCalendar: s.calendarWeeks,
                        githubStatus: "SYNCED",
                        githubLastSyncedAt: new Date(),
                        githubError: null,
                    },
                });
                okCount += 1;
            } else {
                // Preserve previous valid numbers on failure
                await prisma.studentStats.update({
                    where: { id: row.id },
                    data: {
                        githubStatus: "FAILED",
                        githubError: errors.get(key) || "GitHub lookup failed",
                    },
                });
                failCount += 1;
            }
        }

        // Honor GitHub hourly GraphQL point budget automatically
        if (rateLimit && rateLimit.remaining < 50 && rateLimit.resetAt) {
            const waitMs = Math.max(5_000, new Date(rateLimit.resetAt).getTime() - Date.now() + 2_000);
            if (typeof stopAtMs === "number" && Date.now() + waitMs >= stopAtMs) {
                console.log("[GitHub Worker] Reached cutoff while waiting for hourly reset. Resuming tomorrow.");
                break;
            }
            console.log(`[GitHub Worker] Rate limit low (${rateLimit.remaining}). Sleeping ${Math.round(waitMs / 1000)}s until reset.`);
            await sleep(waitMs);
        } else {
            await sleep(400 + jitter(200));
        }
    }

    if (okCount > 0 || failCount > 0) {
        console.log(`[GitHub Worker] Done — synced: ${okCount}, failed: ${failCount}, duration: ${Math.round((Date.now() - startedAt) / 1000)}s`);
    }
}

// ============================================================================
// 2. LEETCODE WORKER (Strictly concurrency: 1, adaptive delay + backoff)
// ============================================================================
export function wakeLeetCodeWorker(stopAtMs = null) {
    if (workers.leetcode) return;
    workers.leetcode = true;

    drainLeetCodeQueue(stopAtMs)
        .catch((err) => console.error("[LeetCode Worker Fatal]:", err.message))
        .finally(() => {
            workers.leetcode = false;
        });
}

async function drainLeetCodeQueue(stopAtMs) {
    let okCount = 0;
    let failCount = 0;
    let consecutiveBlocks = 0;
    const startedAt = Date.now();

    const initialPending = await prisma.studentStats.count({
        where: { leetcodeStatus: "PENDING", leetcodeUsername: { not: null } },
    });
    // Faster gentle pace for small daytime bursts, ultra-gentle for full nightly runs
    const baseDelayMs = initialPending >= 500 ? 3500 : 1800;

    while (!isPastCutoff(stopAtMs)) {
        const next = await prisma.studentStats.findFirst({
            where: {
                leetcodeStatus: "PENDING",
                leetcodeUsername: { not: null },
            },
            orderBy: [{ leetcodeLastSyncedAt: { sort: "asc", nulls: "first" } }],
            select: { id: true, leetcodeUsername: true },
        });

        if (!next) break;

        try {
            const s = await fetchLeetCodeStats(next.leetcodeUsername);
            consecutiveBlocks = 0;
            await prisma.studentStats.update({
                where: { id: next.id },
                data: {
                    leetcodeUsername: s.username,
                    leetcodeSolved: s.totalSolved,
                    leetcodeEasy: s.easySolved,
                    leetcodeMedium: s.mediumSolved,
                    leetcodeHard: s.hardSolved,
                    leetcodeRating: s.contestRating,
                    leetcodeContests: s.contestsAttended,
                    leetcodeGlobalRank: s.globalRanking,
                    ...(s.submissionCalendar ? { leetcodeCalendar: s.submissionCalendar } : {}),
                    leetcodeStatus: "SYNCED",
                    leetcodeLastSyncedAt: new Date(),
                    leetcodeError: null,
                },
            });
            okCount += 1;
        } catch (err) {
            if (err.isRateLimited) {
                consecutiveBlocks += 1;
                const backoffMs = Math.min(300_000, 60_000 * 2 ** (consecutiveBlocks - 1));
                console.warn(`[LeetCode Worker] Rate-limited (${consecutiveBlocks}/${MAX_CONSECUTIVE_BLOCKS}): ${err.message}. Backing off ${backoffMs / 1000}s.`);
                // Keep row PENDING so it retries cleanly without marking valid user failed
                await prisma.studentStats.update({
                    where: { id: next.id },
                    data: { leetcodeError: err.message },
                });
                if (consecutiveBlocks >= MAX_CONSECUTIVE_BLOCKS) {
                    console.error("[LeetCode Worker] Stopping after repeated rate limits; remaining rows stay PENDING.");
                    break;
                }
                await sleep(backoffMs);
                continue;
            }

            // User not found or malformed — mark FAILED but NEVER wipe existing solved counts
            await prisma.studentStats.update({
                where: { id: next.id },
                data: {
                    leetcodeStatus: "FAILED",
                    leetcodeError: err.message,
                },
            });
            failCount += 1;
        }

        await sleep(baseDelayMs + jitter(400));
    }

    if (okCount > 0 || failCount > 0) {
        console.log(`[LeetCode Worker] Done — synced: ${okCount}, failed: ${failCount}, duration: ${Math.round((Date.now() - startedAt) / 1000)}s`);
    }
}

// ============================================================================
// 3. CODEFORCES WORKER (Batched user.info w/ binary split + throttled user.status)
// ============================================================================
export function wakeCodeforcesWorker(stopAtMs = null) {
    if (workers.codeforces) return;
    workers.codeforces = true;

    drainCodeforcesQueue(stopAtMs)
        .catch((err) => console.error("[Codeforces Worker Fatal]:", err.message))
        .finally(() => {
            workers.codeforces = false;
        });
}

async function drainCodeforcesQueue(stopAtMs) {
    let okCount = 0;
    let failCount = 0;
    let consecutiveBlocks = 0;
    const startedAt = Date.now();

    while (!isPastCutoff(stopAtMs)) {
        const rows = await prisma.studentStats.findMany({
            where: {
                codeforcesStatus: "PENDING",
                codeforcesUsername: { not: null },
            },
            orderBy: [{ codeforcesLastSyncedAt: { sort: "asc", nulls: "first" } }],
            take: CODEFORCES_BATCH_SIZE,
            select: { id: true, codeforcesUsername: true },
        });

        if (rows.length === 0) break;

        const uniqueHandles = [...new Set(rows.map((r) => r.codeforcesUsername))];

        let batchResponse;
        try {
            batchResponse = await fetchCodeforcesInfoBatch(uniqueHandles);
            consecutiveBlocks = 0;
        } catch (err) {
            consecutiveBlocks += 1;
            const backoffMs = Math.min(180_000, 30_000 * 2 ** (consecutiveBlocks - 1));
            console.warn(`[Codeforces Worker] Rate-limited (${consecutiveBlocks}/${MAX_CONSECUTIVE_BLOCKS}): ${err.message}. Backing off ${backoffMs / 1000}s.`);
            if (consecutiveBlocks >= MAX_CONSECUTIVE_BLOCKS) break;
            await sleep(backoffMs);
            continue;
        }

        const { results, errors } = batchResponse;

        // Fetch solved counts for valid handles in this batch (gentle 1.1s spacing)
        const solvedMap = new Map();
        const statusErrors = new Map();

        for (const handle of results.keys()) {
            if (isPastCutoff(stopAtMs)) break;
            try {
                const count = await fetchCodeforcesSolvedCount(handle);
                solvedMap.set(handle, count);
            } catch (err) {
                statusErrors.set(handle, err.message);
                if (err.isRateLimited) {
                    await sleep(15_000);
                }
            }
            await sleep(1100 + jitter(200));
        }

        for (const row of rows) {
            const key = row.codeforcesUsername.toLowerCase();
            if (results.has(key)) {
                const info = results.get(key);
                const updatePayload = {
                    codeforcesUsername: info.handle,
                    codeforcesRating: info.rating,
                    codeforcesMaxRating: info.maxRating,
                    codeforcesRank: info.rank,
                    codeforcesStatus: "SYNCED",
                    codeforcesLastSyncedAt: new Date(),
                    codeforcesError: statusErrors.get(key) || null,
                };
                if (solvedMap.has(key)) {
                    updatePayload.codeforcesSolved = solvedMap.get(key);
                }
                await prisma.studentStats.update({
                    where: { id: row.id },
                    data: updatePayload,
                });
                okCount += 1;
            } else {
                // Preserve previous valid numbers on failure
                await prisma.studentStats.update({
                    where: { id: row.id },
                    data: {
                        codeforcesStatus: "FAILED",
                        codeforcesError: errors.get(key) || "Codeforces lookup failed",
                    },
                });
                failCount += 1;
            }
        }
    }

    if (okCount > 0 || failCount > 0) {
        console.log(`[Codeforces Worker] Done — synced: ${okCount}, failed: ${failCount}, duration: ${Math.round((Date.now() - startedAt) / 1000)}s`);
    }
}

// ============================================================================
// NIGHTLY ENQUEUE & STARTUP RESUME HELPERS
// ============================================================================

/**
 * Marks all linked student profiles as PENDING in memory-safe pages of 200
 * and wakes the three parallel platform workers with an optional hard cutoff.
 */
export async function enqueueAllLinkedStudents(stopAtMs = getNextCutoffTimestampIst(7, 30)) {
    const PAGE_SIZE = 200;
    let cursorId = null;
    let queuedCount = 0;

    while (true) {
        const profiles = await prisma.studentProfile.findMany({
            where: {
                OR: [
                    { githubUrl: { not: null } },
                    { leetcodeUrl: { not: null } },
                    { codeforcesUrl: { not: null } },
                ],
            },
            orderBy: { id: "asc" },
            take: PAGE_SIZE,
            ...(cursorId ? { skip: 1, cursor: { id: cursorId } } : {}),
            select: {
                id: true,
                studentId: true,
                githubUrl: true,
                leetcodeUrl: true,
                codeforcesUrl: true,
            },
        });

        if (profiles.length === 0) break;
        cursorId = profiles[profiles.length - 1].id;

        for (const p of profiles) {
            const gh = extractGitHubUsername(p.githubUrl);
            const lc = extractLeetCodeUsername(p.leetcodeUrl);
            const cf = extractCodeforcesHandle(p.codeforcesUrl);

            const data = {};
            if (gh) {
                data.githubUsername = gh;
                data.githubStatus = "PENDING";
            }
            if (lc) {
                data.leetcodeUsername = lc;
                data.leetcodeStatus = "PENDING";
            }
            if (cf) {
                data.codeforcesUsername = cf;
                data.codeforcesStatus = "PENDING";
            }

            if (Object.keys(data).length > 0) {
                await prisma.studentStats.upsert({
                    where: { studentId: p.studentId },
                    create: { studentId: p.studentId, ...data },
                    update: data,
                });
                queuedCount += 1;
            }
        }
    }

    wakeGitHubWorker(stopAtMs);
    wakeLeetCodeWorker(stopAtMs);
    wakeCodeforcesWorker(stopAtMs);

    return { queuedStudents: queuedCount, stopAt: new Date(stopAtMs).toISOString() };
}

/**
 * Resumes any PENDING rows left behind after a server restart or crash.
 * Fails gracefully if PostgreSQL is offline or schema has not been pushed yet.
 */
export async function resumePendingQueues() {
    try {
        const [gh, lc, cf] = await Promise.all([
            prisma.studentStats.count({ where: { githubStatus: "PENDING", githubUsername: { not: null } } }),
            prisma.studentStats.count({ where: { leetcodeStatus: "PENDING", leetcodeUsername: { not: null } } }),
            prisma.studentStats.count({ where: { codeforcesStatus: "PENDING", codeforcesUsername: { not: null } } }),
        ]);

        if (gh > 0) wakeGitHubWorker();
        if (lc > 0) wakeLeetCodeWorker();
        if (cf > 0) wakeCodeforcesWorker();

        if (gh + lc + cf > 0) {
            console.log(`[Leaderboard Sync] Resumed pending queues — GH: ${gh}, LC: ${lc}, CF: ${cf}`);
        }
    } catch (err) {
        console.warn("[Leaderboard Sync] Could not resume queues on startup (DB offline or not pushed):", err.message);
    }
}

export async function getQueueSummary() {
    const [ghGroups, lcGroups, cfGroups] = await Promise.all([
        prisma.studentStats.groupBy({ by: ["githubStatus"], _count: { _all: true } }),
        prisma.studentStats.groupBy({ by: ["leetcodeStatus"], _count: { _all: true } }),
        prisma.studentStats.groupBy({ by: ["codeforcesStatus"], _count: { _all: true } }),
    ]);

    const toMap = (rows, key) =>
        Object.fromEntries(rows.map((r) => [r[key], r._count._all]));

    return {
        runningWorkers: { ...workers },
        githubTokenConfigured: Boolean(env.GITHUB_TOKEN),
        queues: {
            github: toMap(ghGroups, "githubStatus"),
            leetcode: toMap(lcGroups, "leetcodeStatus"),
            codeforces: toMap(cfGroups, "codeforcesStatus"),
        },
    };
}
