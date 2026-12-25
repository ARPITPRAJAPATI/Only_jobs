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
};