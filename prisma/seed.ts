import "dotenv/config";
import { prisma } from "../lib/prisma";

async function main() {
  const linda = await prisma.customer.upsert({
    where: { id: "seed-linda" },
    update: {},
    create: {
      id: "seed-linda",
      name: "Linda Reyes",
      phone: "(817) 555-0139",
      address: "964 Meandering Way",
      city: "Keller",
    },
  });
  const karen = await prisma.customer.upsert({
    where: { id: "seed-karen" },
    update: {},
    create: {
      id: "seed-karen",
      name: "Karen Whitfield",
      phone: "(817) 555-0177",
      address: "233 Ranch House Rd",
      city: "Saginaw",
    },
  });
  await prisma.job.createMany({
    data: [
      {
        service: "Burst Pipe Emergency",
        description: "Pipe burst behind the washer box.",
        status: "scheduled",
        source: "Missed Call",
        urgent: true,
        value: 720,
        assignedTo: "danny",
        customerId: linda.id,
      },
      {
        service: "Slab Leak Repair",
        description: "Hot-side slab leak under the master bath.",
        status: "quoted",
        source: "Call",
        value: 4850,
        customerId: karen.id,
      },
    ],
    skipDuplicates: true,
  });
  console.log("Seeded", await prisma.customer.count(), "customers,", await prisma.job.count(), "jobs");
}

main().finally(() => prisma.$disconnect());
