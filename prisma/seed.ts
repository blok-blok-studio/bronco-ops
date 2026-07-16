import "dotenv/config";
import { prisma } from "../lib/prisma";

async function main() {
  // Customer data starts empty on purpose (fresh start, real clients only).
  // Seeding covers config: crew accounts and the price book.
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
  console.log("Seeded config:", await prisma.user.count(), "users,", await prisma.priceBookItem.count(), "price book items. Customer data untouched.");
}

main().finally(() => prisma.$disconnect());
