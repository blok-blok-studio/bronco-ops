import { spawnSync } from "node:child_process";

const deploymentEnvironment = process.env.VERCEL_ENV;

if (deploymentEnvironment !== "production") {
  console.log(
    `Skipping database migrations for ${deploymentEnvironment ?? "local"} build.`,
  );
  process.exit(0);
}

if (!process.env.DATABASE_URL) {
  console.error(
    "Cannot run production database migrations: DATABASE_URL is not set.",
  );
  process.exit(1);
}

console.log("Production build: applying pending Prisma migrations...");

const npmCommand = process.platform === "win32" ? "npm.cmd" : "npm";
const result = spawnSync(
  npmCommand,
  ["exec", "--", "prisma", "migrate", "deploy"],
  {
    env: process.env,
    stdio: "inherit",
  },
);

if (result.error) {
  console.error("Failed to start Prisma migrations:", result.error.message);
  process.exit(1);
}

process.exit(result.status ?? 1);
