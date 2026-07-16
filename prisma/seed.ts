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
  const priceBook = [
    { name: "Service call & diagnostic", price: 89 },
    { name: "40-gal gas water heater, installed", price: 1650 },
    { name: "50-gal gas water heater, installed", price: 1850 },
    { name: "Tankless water heater, installed", price: 3900 },
    { name: "Drain cleaning, main line", price: 385 },
    { name: "Toilet, supplied & installed", price: 425 },
    { name: "Kitchen faucet, installed", price: 285 },
    { name: "Garbage disposal, installed", price: 320 },
    { name: "Sewer camera inspection", price: 275 },
    { name: "Slab leak detection & access", price: 1200 },
    { name: "Hot line reroute through attic (PEX)", price: 2900 },
    { name: "Water softener flush", price: 99 },
    { name: "Pressure reducing valve, installed", price: 450 },
    { name: "Gas line pressure test", price: 250 },
  ];
  if ((await prisma.priceBookItem.count()) === 0) {
    await prisma.priceBookItem.createMany({ data: priceBook });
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
