const LEETCODE_GRAPHQL_URL = "https://leetcode.com/graphql";

const USER_STATS_QUERY = `
    query getUserStats($username: String!) {
        matchedUser(username: $username) {
            username
            submissionCalendar
            profile {
                aboutMe
                ranking
            }
            submitStatsGlobal {
                acSubmissionNum {
                    difficulty
                    count
                }
            }
        }
        userContestRanking(username: $username) {
            rating
            attendedContestsCount
            globalRanking
            topPercentage
        }
    }
`;

/**
 * Fetches LeetCode accepted problem counts and contest rating via GraphQL.
 * Throws typed errors with `.status` (e.g., 429/403) so the queue can back off cleanly.
 */
export async function fetchLeetCodeStats(username) {
    if (!username) {
        throw new Error("Missing LeetCode username");
    }

    const res = await fetch(LEETCODE_GRAPHQL_URL, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Referer": "https://leetcode.com",
            "User-Agent": "Mozilla/5.0 (compatible; OnlyJobsSync/1.0)",
        },
        body: JSON.stringify({
            query: USER_STATS_QUERY,
            variables: { username },
        }),
        signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
        const err = new Error(`LeetCode HTTP ${res.status}`);
        err.status = res.status;
        err.isRateLimited = res.status === 429 || res.status === 403;
        throw err;
    }

    // Cloudflare/WAF blocks return HTML instead of JSON
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
        const err = new Error("LeetCode returned non-JSON response (possible rate-limit or block)");
        err.status = 429;
        err.isRateLimited = true;
        throw err;
    }

    const json = await res.json();
    const user = json.data?.matchedUser;
    if (!user) {
        const err = new Error(`LeetCode user '${username}' not found`);
        err.isNotFound = true;
        throw err;
    }

    const counts = Object.fromEntries(
        (user.submitStatsGlobal?.acSubmissionNum || []).map((item) => [item.difficulty, item.count])
    );

    const contest = json.data?.userContestRanking;
    let submissionCalendar = null;
    if (typeof user.submissionCalendar === "string" && user.submissionCalendar.trim()) {
        try {
            submissionCalendar = JSON.parse(user.submissionCalendar);
        } catch {
            submissionCalendar = null;
        }
    }

    return {
        username: user.username,
        aboutMe: user.profile?.aboutMe || "",
        totalSolved: counts.All ?? 0,
        easySolved: counts.Easy ?? 0,
        mediumSolved: counts.Medium ?? 0,
        hardSolved: counts.Hard ?? 0,
        contestRating: contest?.rating ? Math.round(contest.rating) : 0,
        contestsAttended: contest?.attendedContestsCount ?? 0,
        globalRanking: contest?.globalRanking ?? user.profile?.ranking ?? null,
        submissionCalendar,
    };
}
