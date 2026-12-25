const CODEFORCES_API_BASE = "https://codeforces.com/api";

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Fetches Codeforces user.info for a batch of handles (max ~50 per call).
 * If a single invalid handle breaks the batch, automatically splits recursively
 * so valid handles still succeed and only bad handles are recorded in `errors`.
 */
export async function fetchCodeforcesInfoBatch(handles) {
    const list = handles.filter(Boolean);
    const results = new Map();
    const errors = new Map();

    if (list.length === 0) {
        return { results, errors };
    }

    const url = `${CODEFORCES_API_BASE}/user.info?handles=${encodeURIComponent(list.join(";"))}`;
    let res;
    try {
        res = await fetch(url, {
            headers: { "User-Agent": "OnlyJobs-Leaderboard-Sync/1.0" },
            signal: AbortSignal.timeout(12_000),
        });
    } catch (networkErr) {
        for (const h of list) {
            errors.set(h.toLowerCase(), networkErr.message || "Codeforces network error");
        }
        return { results, errors };
    }

    let json;
    try {
        json = await res.json();
    } catch {
        for (const h of list) {
            errors.set(h.toLowerCase(), `Codeforces non-JSON response (HTTP ${res.status})`);
        }
        return { results, errors };
    }

    if (json.status === "OK" && Array.isArray(json.result)) {
        // Codeforces returns handles preserving canonical case; map back using requested lowercase keys
        const byLower = new Map(json.result.map((u) => [u.handle.toLowerCase(), u]));
        for (const requested of list) {
            const key = requested.toLowerCase();
            const u = byLower.get(key);
            if (u) {
                results.set(key, {
                    handle: u.handle,
                    rating: u.rating ?? 0,
                    maxRating: u.maxRating ?? 0,
                    rank: u.rank ?? "unrated",
                    maxRank: u.maxRank ?? "unrated",
                });
            } else {
                errors.set(key, `Codeforces handle '${requested}' not returned`);
            }
        }
        return { results, errors };
    }

    const comment = json.comment || `Codeforces HTTP ${res.status}`;

    // Rate-limit / call-limit failure: bubble up so queue backs off
    if (res.status === 429 || res.status === 503 || /call limit/i.test(comment)) {
        const err = new Error(comment);
        err.status = res.status || 429;
        err.isRateLimited = true;
        throw err;
    }

    // Single invalid handle: record error for just this handle
    if (list.length === 1) {
        errors.set(list[0].toLowerCase(), comment);
        return { results, errors };
    }

    // Batch contained an invalid/renamed handle: binary split cleanly
    const mid = Math.ceil(list.length / 2);
    await sleep(300);
    const left = await fetchCodeforcesInfoBatch(list.slice(0, mid));
    await sleep(300);
    const right = await fetchCodeforcesInfoBatch(list.slice(mid));

    for (const [k, v] of left.results) results.set(k, v);
    for (const [k, v] of right.results) results.set(k, v);
    for (const [k, v] of left.errors) errors.set(k, v);
    for (const [k, v] of right.errors) errors.set(k, v);

    return { results, errors };
}

/**
 * Fetches unique accepted problem count for a single Codeforces handle.
 */
export async function fetchCodeforcesSolvedCount(handle) {
    if (!handle) throw new Error("Missing Codeforces handle");

    const url = `${CODEFORCES_API_BASE}/user.status?handle=${encodeURIComponent(handle)}`;
    const res = await fetch(url, {
        headers: { "User-Agent": "OnlyJobs-Leaderboard-Sync/1.0" },
        signal: AbortSignal.timeout(15_000),
    });

    const json = await res.json();
    if (json.status !== "OK" || !Array.isArray(json.result)) {
        const err = new Error(json.comment || `Codeforces user.status HTTP ${res.status}`);
        err.status = res.status;
        err.isRateLimited = res.status === 429 || /call limit/i.test(err.message);
        throw err;
    }

    const solved = new Set();
    for (const sub of json.result) {
        if (sub.verdict === "OK" && sub.problem?.contestId && sub.problem?.index) {
            solved.add(`${sub.problem.contestId}-${sub.problem.index}`);
        }
    }

    return solved.size;
}
