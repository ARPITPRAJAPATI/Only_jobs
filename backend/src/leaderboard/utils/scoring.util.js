// Shared normalization weights & caps — kept 1:1 with frontend/src/lib/rankings-data.ts
export const OVERALL_WEIGHTS = {
    academic: 0.35,
    leetcode: 0.30,
    github: 0.20,
    codeforces: 0.10,
    followers: 0.05,
};

export const SCORE_CAPS = {
    cgpa: 10,
    leetcodeSolved: 800,
    githubContributions: 1200,
    codeforcesRating: 2100,
    followers: 400,
};

function clamp(value, min = 0, max = 100) {
    return Math.max(min, Math.min(max, value));
}

/**
 * Computes normalized 0–100 component scores and the weighted overall score.
 * GitHub contributions and followers use logarithmic damping to reduce gaming.
 */
export function computeNormalizedScores(stats) {
    const academicScore = stats.isAcademicVerified
        ? clamp(((stats.cachedCgpa || 0) / SCORE_CAPS.cgpa) * 100)
        : 0;

    const weightedLc =
        (stats.leetcodeEasy || 0) * 0.7 +
        (stats.leetcodeMedium || 0) * 1.15 +
        (stats.leetcodeHard || 0) * 1.8;
    const leetcodeScore = clamp((weightedLc / (SCORE_CAPS.leetcodeSolved * 1.05)) * 100);

    const gh = stats.githubContributions || 0;
    const githubScore =
        gh > 0
            ? clamp((Math.log10(1 + gh) / Math.log10(1 + SCORE_CAPS.githubContributions)) * 100)
            : 0;

    const cf = stats.codeforcesRating || 0;
    const codeforcesScore = cf > 0 ? clamp((cf / SCORE_CAPS.codeforcesRating) * 100) : 0;

    const fl = stats.followersCount || 0;
    const followersScore =
        fl > 0 ? clamp((Math.log10(1 + fl) / Math.log10(1 + SCORE_CAPS.followers)) * 100) : 0;

    const overallScore = Number(
        (
            academicScore * OVERALL_WEIGHTS.academic +
            leetcodeScore * OVERALL_WEIGHTS.leetcode +
            githubScore * OVERALL_WEIGHTS.github +
            codeforcesScore * OVERALL_WEIGHTS.codeforces +
            followersScore * OVERALL_WEIGHTS.followers
        ).toFixed(1)
    );

    return {
        overallScore,
        academicScore: Math.round(academicScore),
        leetcodeScore: Math.round(leetcodeScore),
        githubScore: Math.round(githubScore),
        codeforcesScore: Math.round(codeforcesScore),
        followersScore: Math.round(followersScore),
    };
}
