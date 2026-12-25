import { env } from "../../../config/env.js";

const GITHUB_GRAPHQL_URL = "https://api.github.com/graphql";
const USER_AGENT = "OnlyJobs-Leaderboard-Sync/1.0";

function buildYearRange() {
    const to = new Date();
    const from = new Date(to);
    from.setFullYear(to.getFullYear() - 1);
    return { from: from.toISOString(), to: to.toISOString() };
}

function mapGitHubUser(node) {
    return {
        username: node.login,
        bio: node.bio || "",
        totalContributions: node.contributionsCollection?.contributionCalendar?.totalContributions ?? 0,
        commits: node.contributionsCollection?.totalCommitContributions ?? 0,
        pullRequests: node.contributionsCollection?.totalPullRequestContributions ?? 0,
        issues: node.contributionsCollection?.totalIssueContributions ?? 0,
        publicRepos: node.repositories?.totalCount ?? 0,
        followers: node.followers?.totalCount ?? 0,
        calendarWeeks: node.contributionsCollection?.contributionCalendar?.weeks ?? [],
    };
}

/**
 * Fetches 1–25 GitHub users in a SINGLE official GraphQL request using aliases.
 * Returns { results: Map<key, stats>, errors: Map<key, string>, rateLimit }.
 */
export async function fetchGitHubStatsBatch(usernames, token = env.GITHUB_TOKEN) {
    if (!token) {
        const err = new Error("GITHUB_TOKEN is not configured in environment");
        err.code = "MISSING_TOKEN";
        throw err;
    }

    const list = usernames.filter(Boolean);
    if (list.length === 0) {
        return { results: new Map(), errors: new Map(), rateLimit: null };
    }

    const { from, to } = buildYearRange();
    const variables = { from, to };
    const varDefs = ["$from: DateTime!", "$to: DateTime!"];
    const fields = [];

    list.forEach((username, index) => {
        const alias = `u${index}`;
        const varName = `login${index}`;
        varDefs.push(`$${varName}: String!`);
        variables[varName] = username;
        fields.push(`
            ${alias}: user(login: $${varName}) {
                login
                bio
                followers { totalCount }
                repositories(privacy: PUBLIC, ownerAffiliations: OWNER) { totalCount }
                contributionsCollection(from: $from, to: $to) {
                    totalCommitContributions
                    totalPullRequestContributions
                    totalIssueContributions
                    contributionCalendar {
                        totalContributions
                        weeks {
                            contributionDays {
                                date
                                contributionCount
                            }
                        }
                    }
                }
            }
        `);
    });

    const query = `
        query (${varDefs.join(", ")}) {
            rateLimit {
                remaining
                resetAt
            }
            ${fields.join("\n")}
        }
    `;

    const res = await fetch(GITHUB_GRAPHQL_URL, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`,
            "User-Agent": USER_AGENT,
        },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(15_000),
    });

    if (res.status === 401 || res.status === 403) {
        const err = new Error(`GitHub auth/rate limit error (HTTP ${res.status})`);
        err.status = res.status;
        throw err;
    }

    if (!res.ok) {
        const err = new Error(`GitHub HTTP ${res.status}`);
        err.status = res.status;
        throw err;
    }

    const json = await res.json();
    const results = new Map();
    const errors = new Map();

    // Map per-alias GraphQL errors (e.g., NOT_FOUND) without failing the whole batch
    const errorByAlias = new Map();
    if (Array.isArray(json.errors)) {
        for (const gqlErr of json.errors) {
            const alias = gqlErr.path?.[0];
            if (alias && typeof alias === "string") {
                errorByAlias.set(alias, gqlErr.message || "GitHub user lookup failed");
            }
        }
    }

    list.forEach((username, index) => {
        const alias = `u${index}`;
        const node = json.data?.[alias];
        if (node) {
            results.set(username.toLowerCase(), mapGitHubUser(node));
        } else {
            errors.set(username.toLowerCase(), errorByAlias.get(alias) || `GitHub user '${username}' not found`);
        }
    });

    return {
        results,
        errors,
        rateLimit: json.data?.rateLimit || null,
    };
}

/**
 * Convenience single-user wrapper.
 */
export async function fetchGitHubStats(username, token = env.GITHUB_TOKEN) {
    const { results, errors } = await fetchGitHubStatsBatch([username], token);
    const key = username.toLowerCase();
    if (results.has(key)) return results.get(key);
    throw new Error(errors.get(key) || `GitHub user '${username}' not found`);
}
