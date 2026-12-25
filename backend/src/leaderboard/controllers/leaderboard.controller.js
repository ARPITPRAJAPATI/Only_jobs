import prisma from "../../config/prisma.js";
import { recomputeAllRanks } from "../services/rank.service.js";
import {
    enqueueAllLinkedStudents,
    getQueueSummary,
} from "../services/sync-queue.service.js";

const VALID_METRICS = new Set(["OVERALL", "ACADEMIC", "LEETCODE", "GITHUB", "CODING"]);

function getRankFieldsForMetric(metric) {
    switch (metric) {
        case "ACADEMIC":
            return { rankKey: "academicRank", prevKey: "previousAcademicRank" };
        case "LEETCODE":
            return { rankKey: "leetcodeRank", prevKey: "previousLeetcodeRank" };
        case "GITHUB":
            return { rankKey: "githubRank", prevKey: "previousGithubRank" };
        case "CODING":
            return { rankKey: "codingRank", prevKey: "previousCodingRank" };
        case "OVERALL":
        default:
            return { rankKey: "overallRank", prevKey: "previousOverallRank" };
    }
}

function getOrderByForMetric(metric) {
    switch (metric) {
        case "ACADEMIC":
            return [{ cachedCgpa: "desc" }, { overallScore: "desc" }];
        case "LEETCODE":
            return [{ leetcodeSolved: "desc" }, { leetcodeRating: "desc" }];
        case "GITHUB":
            return [{ githubContributions: "desc" }, { githubPrs: "desc" }];
        case "CODING":
            return [
                { codeforcesRating: "desc" },
                { codeforcesMaxRating: "desc" },
                { codeforcesSolved: "desc" },
            ];
        case "OVERALL":
        default:
            return [{ overallScore: "desc" }, { cachedCgpa: "desc" }];
    }
}

function getTieKey(row, metric) {
    switch (metric) {
        case "ACADEMIC":
            return row.cachedCgpa.toFixed(2);
        case "LEETCODE":
            return String(row.leetcodeSolved);
        case "GITHUB":
            return String(row.githubContributions);
        case "CODING":
            return String(row.codeforcesRating);
        case "OVERALL":
        default:
            return row.overallScore.toFixed(1);
    }
}

function formatRow(row, rank, previousRank) {
    const profile = row.student.studentProfile;
    return {
        id: row.student.id,
        name: row.student.name,
        rollNumber: row.student.rollNumber,
        branch: row.student.branch,
        batch: row.student.batch,
        avatarUrl: profile?.avatarUrl ?? null,
        username: profile?.username ?? null,
        rank,
        previousRank,
        delta: previousRank != null ? previousRank - rank : 0,
        overallScore: row.overallScore,
        breakdown: {
            academic: row.academicScore,
            leetcode: row.leetcodeScore,
            github: row.githubScore,
            codeforces: row.codeforcesScore,
            followers: row.followersScore,
        },
        verifiedCgpa: row.cachedCgpa,
        isAcademicVerified: row.isAcademicVerified,
        activeBacklogs: row.activeBacklogs,
        githubHandle: row.githubUsername,
        githubContributions: row.githubContributions,
        githubCommits: row.githubCommits,
        githubPrs: row.githubPrs,
        githubRepos: row.githubRepos,
        leetcodeHandle: row.leetcodeUsername,
        leetcodeSolved: row.leetcodeSolved,
        leetcodeEasy: row.leetcodeEasy,
        leetcodeMedium: row.leetcodeMedium,
        leetcodeHard: row.leetcodeHard,
        leetcodeRating: row.leetcodeRating,
        codeforcesHandle: row.codeforcesUsername,
        codeforcesRating: row.codeforcesRating,
        codeforcesMaxRating: row.codeforcesMaxRating,
        codeforcesSolved: row.codeforcesSolved,
        followersCount: row.followersCount,
        lastRankedAt: row.lastRankedAt,
        syncStatus: {
            github: row.githubStatus,
            leetcode: row.leetcodeStatus,
            codeforces: row.codeforcesStatus,
        },
    };
}

/**
 * GET /api/leaderboard?metric=OVERALL&department=ALL&batch=ALL&search=&page=1&limit=20
 * Public browseable; attaches logged-in student's standing when authenticated.
 */
export async function getLeaderboard(req, res) {
    try {
        const rawMetric = String(req.query.metric || "OVERALL").toUpperCase();
        const metric = VALID_METRICS.has(rawMetric) ? rawMetric : "OVERALL";
        const department = String(req.query.department || "ALL").toUpperCase();
        const batch = String(req.query.batch || "ALL");
        const search = String(req.query.search || "").trim();
        const pageNum = Math.max(1, parseInt(req.query.page, 10) || 1);
        const take = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
        const skip = (pageNum - 1) * take;

        const isGlobalCohort = department === "ALL" && batch === "ALL";
        const { rankKey, prevKey } = getRankFieldsForMetric(metric);

        const studentFilter = {};
        if (department !== "ALL") {
            studentFilter.branch = { equals: department, mode: "insensitive" };
        }
        if (batch !== "ALL") {
            const parsedBatch = parseInt(batch, 10);
            if (!Number.isNaN(parsedBatch)) studentFilter.batch = parsedBatch;
        }

        const where = Object.keys(studentFilter).length > 0 ? { student: studentFilter } : {};

        const orderBy = getOrderByForMetric(metric);

        // Fetch cohort rows sorted by active metric so DENSE_RANK stays true even when searching
        const cohortRows = await prisma.studentStats.findMany({
            where,
            orderBy,
            include: {
                student: {
                    select: {
                        id: true,
                        name: true,
                        rollNumber: true,
                        branch: true,
                        batch: true,
                        userId: true,
                        studentProfile: {
                            select: { avatarUrl: true, username: true },
                        },
                    },
                },
            },
        });

        let currentRank = 0;
        let lastKey = null;
        const rankedCohort = cohortRows.map((row, idx) => {
            const key = getTieKey(row, metric);
            if (key !== lastKey) {
                currentRank = idx + 1;
                lastKey = key;
            }
            const rank = isGlobalCohort && row[rankKey] != null ? row[rankKey] : currentRank;
            const prevRank = isGlobalCohort ? (row[prevKey] ?? rank) : null;
            return formatRow(row, rank, prevRank);
        });

        const searchLower = search.toLowerCase();
        const filtered = searchLower
            ? rankedCohort.filter(
                  (s) =>
                      s.name.toLowerCase().includes(searchLower) ||
                      s.rollNumber.toLowerCase().includes(searchLower) ||
                      (s.githubHandle?.toLowerCase().includes(searchLower) ?? false) ||
                      (s.leetcodeHandle?.toLowerCase().includes(searchLower) ?? false) ||
                      (s.codeforcesHandle?.toLowerCase().includes(searchLower) ?? false)
              )
            : rankedCohort;

        let myStanding = null;
        if (req.user?.id && req.user.role === "STUDENT") {
            const me = await prisma.student.findUnique({
                where: { userId: req.user.id },
                select: { id: true },
            });
            if (me) {
                myStanding = rankedCohort.find((s) => s.id === me.id) ?? null;
            }
        }

        const lastRankedAt = cohortRows.reduce((latest, r) => {
            if (!r.lastRankedAt) return latest;
            return !latest || r.lastRankedAt > latest ? r.lastRankedAt : latest;
        }, null);

        return res.status(200).json({
            success: true,
            data: filtered.slice(skip, skip + take),
            meta: {
                metric,
                department,
                batch,
                isGlobalCohort,
                lastRankedAt,
                cohortSize: rankedCohort.length,
                myStanding,
            },
            pagination: {
                page: pageNum,
                limit: take,
                total: filtered.length,
                totalPages: Math.ceil(filtered.length / take) || 1,
            },
        });
    } catch (error) {
        console.error("[getLeaderboard Error]:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to retrieve leaderboard",
            error: error.message,
        });
    }
}

/**
 * GET /api/leaderboard/me (Authenticated student's own stats & sync statuses)
 */
export async function getMyStats(req, res) {
    try {
        const student = await prisma.student.findUnique({
            where: { userId: req.user.id },
            select: { id: true, stats: true },
        });

        if (!student) {
            return res.status(404).json({
                success: false,
                message: "Student record not found",
            });
        }

        return res.status(200).json({
            success: true,
            data: student.stats ?? null,
        });
    } catch (error) {
        console.error("[getMyStats Error]:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch coding stats",
            error: error.message,
        });
    }
}

/**
 * GET /api/leaderboard/stats/:studentId (Public read for profile cards & PENDING polling)
 */
export async function getStudentStatsById(req, res) {
    try {
        const { studentId } = req.params;
        const stats = await prisma.studentStats.findUnique({
            where: { studentId },
        });

        return res.status(200).json({
            success: true,
            data: stats ?? null,
        });
    } catch (error) {
        console.error("[getStudentStatsById Error]:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch student stats",
            error: error.message,
        });
    }
}

/**
 * GET /api/leaderboard/sync/status (Admin only)
 */
export async function getSyncStatus(req, res) {
    try {
        const summary = await getQueueSummary();
        return res.status(200).json({
            success: true,
            data: summary,
        });
    } catch (error) {
        console.error("[getSyncStatus Error]:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch sync queue status",
            error: error.message,
        });
    }
}

/**
 * POST /api/leaderboard/sync/enqueue-all (Admin only — manually triggers nightly queue)
 */
export async function triggerFullSync(req, res) {
    try {
        const result = await enqueueAllLinkedStudents();
        return res.status(202).json({
            success: true,
            message: "Nightly stats sync queue started in background",
            data: result,
        });
    } catch (error) {
        console.error("[triggerFullSync Error]:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to enqueue stats sync",
            error: error.message,
        });
    }
}

/**
 * POST /api/leaderboard/recompute-ranks (Admin only — manual atomic rank refresh)
 */
export async function triggerRankRecompute(req, res) {
    try {
        const result = await recomputeAllRanks();
        return res.status(200).json({
            success: true,
            message: "Leaderboard ranks recomputed successfully",
            data: result,
        });
    } catch (error) {
        console.error("[triggerRankRecompute Error]:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to recompute ranks",
            error: error.message,
        });
    }
}
