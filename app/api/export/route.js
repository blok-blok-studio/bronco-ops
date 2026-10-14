import { NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { paymentDollars } from "@/lib/server/ops";

export const dynamic = "force-dynamic";

const esc = (v) => {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

// Money ledger CSV for taxes/bookkeeping. Crew only. Rows that belong to a
// test job (Job.isTest) are left out: a relay check is not revenue.
export async function GET(req) {
  const user = await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const [payments, expenses] = await Promise.all([
    prisma.payment.findMany({ include: { job: { include: { customer: true } } }, orderBy: { createdAt: "asc" } }),
    prisma.expense.findMany({ include: { job: { include: { customer: true } } }, orderBy: { date: "asc" } }),
  ]);

  const rows = [["date", "direction", "type", "method", "amount_usd", "customer", "job_id", "note", "recorded_by"]];
  for (const p of payments) {
    if (p.job?.isTest) continue;
    rows.push([
      p.createdAt.toISOString().slice(0, 10),
      "in",
      p.kind,
      p.method,
      // The bookkeeping export above all must not round a taxed sale.
      paymentDollars(p),
      p.job?.customer?.name || "",
      p.jobId || "",
      p.note || "",
      p.recordedBy || "",
    ]);
  }
  for (const e of expenses) {
    if (e.job?.isTest) continue;
    rows.push([
      e.date.toISOString().slice(0, 10),
      "out",
      e.category,
      "",
      e.amount,
      e.job?.customer?.name || "",
      e.jobId || "",
      e.note || "",
      e.recordedBy || "",
    ]);
  }
  const csv = rows.map((r) => r.map(esc).join(",")).join("\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="bronco-ledger-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
