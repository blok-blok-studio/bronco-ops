import "dotenv/config";
import { prisma } from "../lib/prisma";
import seed from "../data/seed.json";

async function main() {
  // Clear the pre-Phase-1 starter rows (kept only sample data).
  await prisma.job.deleteMany({ where: { customerId: { in: ["seed-linda", "seed-karen"] } } });
  await prisma.customer.deleteMany({ where: { id: { in: ["seed-linda", "seed-karen"] } } });

  for (const j of (seed as any).jobs) {
    const exists = await prisma.job.findUnique({ where: { id: j.id } });
    if (exists) continue;
    const customer = await prisma.customer.create({
      data: {
        name: j.customer.name,
        phone: j.customer.phone,
        address: j.customer.address,
        city: j.customer.city,
      },
    });
    await prisma.job.create({
      data: {
        id: j.id,
        service: j.service,
        desc: j.desc || "",
        status: j.status,
        source: j.source || "Call",
        aiAnswered: Boolean(j.aiAnswered),
        urgent: Boolean(j.urgent),
        enroute: Boolean(j.enroute),
        value: j.value || 0,
        assignedTo: j.assignedTo || null,
        sortOrder: j.order || null,
        coords: j.coords || null,
        quote: j.quote || null,
        depositInvoice: j.depositInvoice || null,
        invoice: j.invoice || null,
        completion: j.completion || null,
        tracking: j.enroute ? { startedAt: Date.now() - 6.5 * 60 * 1000, durationMin: 14 } : null,
        messages: j.messages || [],
        customerId: customer.id,
      },
    });
  }
  for (const u of [
    { username: "colton", name: "Colton", role: "owner" },
    { username: "luke", name: "Luke", role: "tech" },
    { username: "chase", name: "Chase", role: "admin" },
  ]) {
    await prisma.user.upsert({ where: { username: u.username }, update: {}, create: u });
  }
  console.log(
    "Seeded:",
    await prisma.customer.count(),
    "customers,",
    await prisma.job.count(),
    "jobs,",
    await prisma.user.count(),
    "users"
  );
}

main().finally(() => prisma.$disconnect());
