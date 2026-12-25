import { env } from "../../config/env.js";
import { enqueueAllLinkedStudents, getNextCutoffTimestampIst } from "./sync-queue.service.js";
import { recomputeAllRanks } from "./rank.service.js";

let timerId = null;
let lastEnqueueDateIst = null;
let lastRankDateIst = null;

function getIstClock() {
    const now = new Date();
    const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
    }).formatToParts(now);

    const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    const hour = parseInt(map.hour, 10) % 24;
    const minute = parseInt(map.minute, 10);
    const dateKey = `${map.year}-${map.month}-${map.day}`;

    return { dateKey, hour, minute };
}

/**
 * Zero-dependency IST scheduler for the nightly 12:00 AM – 8:00 AM window:
 *   • 12:00 AM IST: enqueue all linked profiles; workers run until 7:30 AM hard cutoff
 *   •  7:45 AM IST: atomically recompute verified CGPA, scores, and daily DENSE_RANK snapshots
 */
export function startLeaderboardScheduler() {
    if (!env.ENABLE_STATS_CRON) {
        console.log("[Leaderboard Scheduler] Disabled via ENABLE_STATS_CRON=false");
        return;
    }

    if (timerId) return;

    timerId = setInterval(async () => {
        const { dateKey, hour, minute } = getIstClock();

        // 12:00–12:04 AM IST: launch nightly queue with 7:30 AM hard cutoff
        if (hour === 0 && minute < 5 && lastEnqueueDateIst !== dateKey) {
            lastEnqueueDateIst = dateKey;
            try {
                const cutoff = getNextCutoffTimestampIst(7, 30);
                const result = await enqueueAllLinkedStudents(cutoff);
                console.log(`[Leaderboard Scheduler] Nightly enqueue started (${dateKey}):`, result);
            } catch (err) {
                console.error("[Leaderboard Scheduler] Nightly enqueue failed:", err.message);
            }
        }

        // 7:45–7:49 AM IST: flip all ranks atomically before 8:00 AM morning reveal
        if (hour === 7 && minute >= 45 && minute < 50 && lastRankDateIst !== dateKey) {
            lastRankDateIst = dateKey;
            try {
                await recomputeAllRanks();
            } catch (err) {
                console.error("[Leaderboard Scheduler] Rank recompute failed:", err.message);
            }
        }
    }, 60_000);

    // Allow Node process to exit cleanly during graceful shutdown / tests
    if (typeof timerId.unref === "function") {
        timerId.unref();
    }

    console.log("[Leaderboard Scheduler] Active (IST window: 12:00 AM enqueue → 7:30 AM cutoff → 7:45 AM rank flip)");
}

export function stopLeaderboardScheduler() {
    if (timerId) {
        clearInterval(timerId);
        timerId = null;
    }
}
