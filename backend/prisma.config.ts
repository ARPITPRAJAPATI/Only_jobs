
import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // Use session-mode pooler (DIRECT_URL :5432) for DDL/migrations when set;
    // fall back to DATABASE_URL for local Docker Postgres.
    url: process.env.DIRECT_URL || env("DATABASE_URL"),
  },
});
