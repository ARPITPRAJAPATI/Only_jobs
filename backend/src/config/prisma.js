import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.ts";
import pg from "pg";

const { Pool } = pg;

const connectionString = process.env.DATABASE_URL || "";

let isLocalDb = false;
try {
    const hostname = new URL(connectionString).hostname;
    isLocalDb = hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
} catch {
    isLocalDb = connectionString.includes("localhost") || connectionString.includes("127.0.0.1");
}

const pool = new Pool({
    connectionString,
    ...(isLocalDb
        ? {}
        : {
              ssl: { rejectUnauthorized: false },
              max: 10,
              idleTimeoutMillis: 30000,
              connectionTimeoutMillis: 10000,
          }),
});

const adapter = new PrismaPg(pool);

const prisma = new PrismaClient({
    adapter,
});

export default prisma;