import "dotenv/config";
import { prisma } from "../lib/prisma";

async function main() {
  const jobs = await prisma.job.findMany({ include: { customer: true }, take: 5 });
  console.log(`✅ Connected. ${jobs.length} jobs in Prisma Postgres:`);
  for (const j of jobs) {
    console.log(`   - ${j.customer.name}: ${j.service} [${j.status}] $${j.value}`);
  }
}

main()
  .catch((e) => {
    console.error("❌ Verification failed:", e.message);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
