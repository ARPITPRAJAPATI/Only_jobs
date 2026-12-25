import prisma from "../../config/prisma.js";
import { computeNormalizedScores } from "../utils/scoring.util.js";

function computeVerifiedAcademics(records) {
    const verified = (records || [])
        .filter((r) => r.isVerified)
        .sort((a, b) => b.semester - a.semester);

    if (verified.length === 0) {
        return {
            cachedCgpa: 0,
            isAcademicVerified: false,
            activeBacklogs: 0,
        };
    }

    const latest = verified[0];
    const cachedCgpa =
        latest.cgpa && latest.cgpa > 0
            ? Number(latest.cgpa.toFixed(2))
            : Number((verified.reduce((sum, r) => sum + r.sgpa, 0) / verified.length).toFixed(2));

    return {
        cachedCgpa,
        isAcademicVerified: true,
        activeBacklogs: latest.backlogs || 0,
    };
}

function assignDenseRanks(items, sortFn, keyFn) {
    const sorted = [...items].sort(sortFn);
    const rankMap = new Map();

    let currentRank = 0;
    let lastKey = null;

    sorted.forEach((item, idx) => {
        const key = keyFn(item);
        if (key !== lastKey) {
            currentRank = idx + 1;
            lastKey = key;
        }
        rankMap.set(item.studentId, currentRank);
    });

    return rankMap;
}

/**
 * Recomputes verified academic cache, normalized 0–100 scores, and global DENSE_RANK
 * snapshots for every student in one atomic wave (safe to run at ~7:45 AM IST).
 */
export async function recomputeAllRanks() {
    const startedAt = Date.now();
    const rankedAt = new Date();

    const students = await prisma.student.findMany({
        select: {
            id: true,
            academicRecords: {
                select: {
                    semester: true,
                    sgpa: true,
                    cgpa: true,
                    backlogs: true,
                    isVerified: true,
                },
            },
            stats: true,
        },
    });

    // Only rank students who either have verified academics or an existing stats record
    const entries = [];
    for (const student of students) {
        const academic = computeVerifiedAcademics(student.academicRecords);
        const existing = student.stats;

        if (!existing && !academic.isAcademicVerified) continue;

        const merged = {
            studentId: student.id,
            existing,
            ...academic,
            leetcodeSolved: existing?.leetcodeSolved ?? 0,
            leetcodeEasy: existing?.leetcodeEasy ?? 0,
            leetcodeMedium: existing?.leetcodeMedium ?? 0,
            leetcodeHard: existing?.leetcodeHard ?? 0,
            leetcodeRating: existing?.leetcodeRating ?? 0,
            githubContributions: existing?.githubContributions ?? 0,
            githubPrs: existing?.githubPrs ?? 0,
            codeforcesRating: existing?.codeforcesRating ?? 0,
            codeforcesMaxRating: existing?.codeforcesMaxRating ?? 0,
            codeforcesSolved: existing?.codeforcesSolved ?? 0,
            followersCount: existing?.followersCount ?? 0,
        };

        entries.push({
            ...merged,
            scores: computeNormalizedScores(merged),
        });
    }

    if (entries.length === 0) {
        return { rankedStudents: 0, durationMs: Date.now() - startedAt };
    }

    const overallRanks = assignDenseRanks(
        entries,
        (a, b) => b.scores.overallScore - a.scores.overallScore || b.cachedCgpa - a.cachedCgpa,
        (x) => x.scores.overallScore.toFixed(1)
    );
    const academicRanks = assignDenseRanks(
        entries,
        (a, b) => b.cachedCgpa - a.cachedCgpa || b.scores.overallScore - a.scores.overallScore,
        (x) => x.cachedCgpa.toFixed(2)
    );
    const leetcodeRanks = assignDenseRanks(
        entries,
        (a, b) => b.leetcodeSolved - a.leetcodeSolved || b.leetcodeRating - a.leetcodeRating,
        (x) => String(x.leetcodeSolved)
    );
    const githubRanks = assignDenseRanks(
        entries,
        (a, b) => b.githubContributions - a.githubContributions || b.githubPrs - a.githubPrs,
        (x) => String(x.githubContributions)
    );
    const codingRanks = assignDenseRanks(
        entries,
        (a, b) =>
            b.codeforcesRating - a.codeforcesRating ||
            b.codeforcesMaxRating - a.codeforcesMaxRating ||
            b.codeforcesSolved - a.codeforcesSolved,
        (x) => String(x.codeforcesRating)
    );

    // Chunked transactions keep memory & locks tight even for 7,000+ students
    const CHUNK_SIZE = 200;
    for (let i = 0; i < entries.length; i += CHUNK_SIZE) {
        const chunk = entries.slice(i, i + CHUNK_SIZE);
        await prisma.$transaction(
            chunk.map((e) => {
                const newOverall = overallRanks.get(e.studentId);
                const newAcademic = academicRanks.get(e.studentId);
                const newLeetcode = leetcodeRanks.get(e.studentId);
                const newGithub = githubRanks.get(e.studentId);
                const newCoding = codingRanks.get(e.studentId);

                const data = {
                    cachedCgpa: e.cachedCgpa,
                    isAcademicVerified: e.isAcademicVerified,
                    activeBacklogs: e.activeBacklogs,
                    overallScore: e.scores.overallScore,
                    academicScore: e.scores.academicScore,
                    leetcodeScore: e.scores.leetcodeScore,
                    githubScore: e.scores.githubScore,
                    codeforcesScore: e.scores.codeforcesScore,
                    followersScore: e.scores.followersScore,
                    previousOverallRank: e.existing?.overallRank ?? newOverall,
                    overallRank: newOverall,
                    previousAcademicRank: e.existing?.academicRank ?? newAcademic,
                    academicRank: newAcademic,
                    previousLeetcodeRank: e.existing?.leetcodeRank ?? newLeetcode,
                    leetcodeRank: newLeetcode,
                    previousGithubRank: e.existing?.githubRank ?? newGithub,
                    githubRank: newGithub,
                    previousCodingRank: e.existing?.codingRank ?? newCoding,
                    codingRank: newCoding,
                    lastRankedAt: rankedAt,
                };

                return prisma.studentStats.upsert({
                    where: { studentId: e.studentId },
                    create: { studentId: e.studentId, ...data },
                    update: data,
                });
            })
        );
    }

    const summary = {
        rankedStudents: entries.length,
        lastRankedAt: rankedAt.toISOString(),
        durationMs: Date.now() - startedAt,
    };
    console.log("[Rank Engine] Recomputed:", summary);
    return summary;
}
