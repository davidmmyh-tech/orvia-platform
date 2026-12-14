import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  // A folder: one file per area (accounts, billing, ai, ...). Every model sees the others.
  schema: "prisma/schema",
  migrations: { path: "prisma/migrations" },
  datasource: {
    // A placeholder lets `prisma generate` run without a database (CI, Docker build).
    url: process.env.DATABASE_URL ?? "postgresql://placeholder:placeholder@localhost:5432/placeholder",
  },
});
