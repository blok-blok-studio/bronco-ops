// Server-side only. Never import from browser/client components.
import { PrismaClient } from "../generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const adapter = new PrismaPg({
  // Falls back to a placeholder so module load never throws at build time;
  // queries fail (and routes 503) until DATABASE_URL is really set.
  connectionString: process.env.DATABASE_URL ?? "postgres://placeholder:placeholder@localhost:5432/placeholder",
});

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    adapter,
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

export default prisma;
