import "dotenv/config";

const requiredEnvVariables = [
    "DATABASE_URL",
    "JWT_SECRET",
];

for (const variable of requiredEnvVariables) {
    if (!process.env[variable]) {
        throw new Error(`Missing required environment variable: ${variable}`);
    }
}

export const env = {
    PORT: process.env.PORT || 5000,
    DATABASE_URL: process.env.DATABASE_URL,
    DIRECT_URL: process.env.DIRECT_URL || "",
    JWT_SECRET: process.env.JWT_SECRET,
    JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || "1d",
    GITHUB_TOKEN: process.env.GITHUB_TOKEN || "",
    ENABLE_STATS_CRON: process.env.ENABLE_STATS_CRON !== "false",
    ALERT_GMAIL_USER: process.env.ALERT_GMAIL_USER || "",
    ALERT_GMAIL_APP_PASSWORD: process.env.ALERT_GMAIL_APP_PASSWORD || "",
    ALERT_GMAIL_LABEL: process.env.ALERT_GMAIL_LABEL || "JobAlerts",
    ENABLE_JOB_EMAIL_CRON: process.env.ENABLE_JOB_EMAIL_CRON !== "false",
    ENABLE_ATS_CRON: process.env.ENABLE_ATS_CRON !== "false",
    DAILY_OFFCAMPUS_JOB_LIMIT: Math.max(1, Number.parseInt(process.env.DAILY_OFFCAMPUS_JOB_LIMIT || "30", 10) || 30),
};