const RESERVED_GITHUB = new Set([
    "orgs",
    "settings",
    "explore",
    "features",
    "topics",
    "marketplace",
    "about",
    "login",
    "signup",
    "pricing",
    "sponsors",
    "trending",
]);

const RESERVED_LEETCODE = new Set([
    "problems",
    "contest",
    "discuss",
    "explore",
    "studyplan",
    "problemset",
    "u",
    "profile",
    "accounts",
]);

const RESERVED_CODEFORCES = new Set([
    "contests",
    "problemset",
    "gyms",
    "groups",
    "ratings",
    "edu",
    "catalog",
    "api",
    "profile",
]);

function parseUrlSafely(raw) {
    return new URL(raw.startsWith("http://") || raw.startsWith("https://") ? raw : `https://${raw}`);
}

/**
 * Extracts a clean GitHub login from a full URL, shorthand path, or bare handle.
 * Returns null if invalid or reserved.
 */
export function extractGitHubUsername(input) {
    if (!input || typeof input !== "string") return null;
    const raw = input.trim().replace(/^@/, "");
    if (!raw) return null;

    if (!raw.includes("/") && !raw.includes(".")) {
        return /^[a-zA-Z0-9-]{1,39}$/.test(raw) && !RESERVED_GITHUB.has(raw.toLowerCase()) ? raw : null;
    }

    try {
        const url = parseUrlSafely(raw);
        const host = url.hostname.toLowerCase();
        if (host !== "github.com" && host !== "www.github.com") return null;

        const segment = url.pathname.split("/").filter(Boolean)[0];
        if (!segment || RESERVED_GITHUB.has(segment.toLowerCase())) return null;
        return /^[a-zA-Z0-9-]{1,39}$/.test(segment) ? segment : null;
    } catch {
        return null;
    }
}

/**
 * Extracts a clean LeetCode username from /u/<user>, /<user>, or bare handle.
 */
export function extractLeetCodeUsername(input) {
    if (!input || typeof input !== "string") return null;
    const raw = input.trim().replace(/^@/, "");
    if (!raw) return null;

    if (!raw.includes("/") && !raw.includes(".")) {
        return /^[a-zA-Z0-9_-]{1,50}$/.test(raw) && !RESERVED_LEETCODE.has(raw.toLowerCase()) ? raw : null;
    }

    try {
        const url = parseUrlSafely(raw);
        const host = url.hostname.toLowerCase();
        if (host !== "leetcode.com" && host !== "www.leetcode.com") return null;

        const parts = url.pathname.split("/").filter(Boolean);
        const username = parts[0]?.toLowerCase() === "u" ? parts[1] : parts[0];
        if (!username || RESERVED_LEETCODE.has(username.toLowerCase())) return null;
        return /^[a-zA-Z0-9_-]{1,50}$/.test(username) ? username : null;
    } catch {
        return null;
    }
}

/**
 * Extracts a clean Codeforces handle from /profile/<handle> or bare handle.
 */
export function extractCodeforcesHandle(input) {
    if (!input || typeof input !== "string") return null;
    const raw = input.trim().replace(/^@/, "");
    if (!raw) return null;

    if (!raw.includes("/") && !raw.includes(".")) {
        return /^[a-zA-Z0-9._-]{3,24}$/.test(raw) && !RESERVED_CODEFORCES.has(raw.toLowerCase()) ? raw : null;
    }

    try {
        const url = parseUrlSafely(raw);
        const host = url.hostname.toLowerCase();
        if (host !== "codeforces.com" && host !== "www.codeforces.com") return null;

        const parts = url.pathname.split("/").filter(Boolean);
        const handle = parts[0]?.toLowerCase() === "profile" ? parts[1] : parts[0];
        if (!handle || RESERVED_CODEFORCES.has(handle.toLowerCase())) return null;
        return /^[a-zA-Z0-9._-]{3,24}$/.test(handle) ? handle : null;
    } catch {
        return null;
    }
}
