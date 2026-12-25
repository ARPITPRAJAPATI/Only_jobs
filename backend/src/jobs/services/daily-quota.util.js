import prisma from "../../config/prisma.js";
import { env } from "../../config/env.js";

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * Returns the UTC Date corresponding to 00:00:00 IST for the current IST calendar day.
 */
export function getIstDayStartUtc(now = new Date()) {
    const istNow = new Date(now.getTime() + IST_OFFSET_MS);
    const istMidnightUtc = Date.UTC(
        istNow.getUTCFullYear(),
        istNow.getUTCMonth(),
        istNow.getUTCDate(),
        0,
        0,
        0,
        0,
    );
    return new Date(istMidnightUtc - IST_OFFSET_MS);
}

/**
 * Shared daily cap across Gmail Alert Sync + ATS Board Sync (resets 12:00 AM IST).
 */
export async function getRemainingDailyJobSlots() {
    const limit = env.DAILY_OFFCAMPUS_JOB_LIMIT;
    const startOfIstDay = getIstDayStartUtc();
    const usedToday = await prisma.offCampusJob.count({
        where: {
            createdAt: { gte: startOfIstDay },
        },
    });
    return {
        limit,
        usedToday,
        remaining: Math.max(0, limit - usedToday),
        resetsAtIst: "12:00 AM IST",
    };
}
