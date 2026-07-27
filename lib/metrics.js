"use client";

// Tech scoreboard math, shared by the tech's own view and the admin Reports
// table. Three numbers per tech — conversion rate, sold revenue, collected
// revenue — scoped to a period: the current month (resets monthly), year to
// date, or an archived month/year.

import { jobTotal } from "./actions";

// When the sale actually happened: signature time, else completion, else the
// job's creation. Legacy jobs without signedAtTs still land in a sane bucket.
function soldTs(j) {
  return (
    j.quote?.signedAtTs ||
    j.completion?.tsMs ||
    (j.createdAt ? Date.parse(j.createdAt) : null)
  );
}

export function inPeriod(ts, period) {
  if (!period || period.kind === "all") return true;
  if (!ts) return false;
  const d = new Date(ts);
  if (period.kind === "month") {
    return d.getFullYear() === period.year && d.getMonth() === period.month;
  }
  return d.getFullYear() === period.year; // "year" = YTD / archived year
}

export function periodLabel(period) {
  if (period.kind === "month") {
    return new Date(period.year, period.month, 1).toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
    });
  }
  return period.year === new Date().getFullYear() ? "Year to date" : String(period.year);
}

// Current month first (the monthly reset Colton asked for), then YTD, then
// archived months and years pulled from the data itself.
export function periodOptions(jobs, payments) {
  const now = new Date();
  const opts = [
    { key: "month-now", kind: "month", year: now.getFullYear(), month: now.getMonth(), label: "This month" },
    { key: "ytd", kind: "year", year: now.getFullYear(), label: "Year to date" },
  ];
  const seenMonths = new Set([`${now.getFullYear()}-${now.getMonth()}`]);
  const seenYears = new Set([now.getFullYear()]);
  const stamp = (ts) => {
    if (!ts) return;
    const d = new Date(ts);
    seenMonths.add(`${d.getFullYear()}-${d.getMonth()}`);
    seenYears.add(d.getFullYear());
  };
  (jobs || []).forEach((j) => stamp(soldTs(j)));
  (payments || []).forEach((p) => stamp(p.at ? Date.parse(p.at) : null));
  const archiveMonths = [...seenMonths]
    .map((k) => k.split("-").map(Number))
    .filter(([y, m]) => !(y === now.getFullYear() && m === now.getMonth()))
    .sort((a, b) => b[0] - a[0] || b[1] - a[1])
    .slice(0, 12);
  for (const [year, month] of archiveMonths) {
    opts.push({
      key: `month-${year}-${month}`,
      kind: "month",
      year,
      month,
      label: periodLabel({ kind: "month", year, month }),
    });
  }
  for (const year of [...seenYears].filter((y) => y !== now.getFullYear()).sort((a, b) => b - a)) {
    opts.push({ key: `year-${year}`, kind: "year", year, label: String(year) });
  }
  return opts;
}

export function techMetrics(jobs, payments, tech, period) {
  const mine = (jobs || []).filter((j) => j.assignedTo === tech);
  const isWon = (j) => j.quote?.status === "approved" || ["done", "paid"].includes(j.status);
  // Colton's definition, verbatim: "jobs that they go out to, what their
  // closing rate is." Run = the tech actually went out (in progress or
  // beyond) — a quote texted from the couch is not a run.
  const ran = mine.filter(
    (j) => ["in_progress", "done", "paid"].includes(j.status) && inPeriod(soldTs(j), period)
  );
  const won = ran.filter(isWon);
  // Sold revenue counts every signed quote in the period, even when the
  // visit hasn't happened yet — sold is sold.
  const soldJobs = mine.filter((j) => isWon(j) && inPeriod(soldTs(j), period));
  const myIds = new Set(mine.map((j) => j.id));
  const collected = (payments || [])
    .filter(
      (p) =>
        p.jobId &&
        myIds.has(p.jobId) &&
        ["deposit", "final"].includes(p.kind) &&
        inPeriod(p.at ? Date.parse(p.at) : null, period)
    )
    .reduce((s, p) => s + Number(p.amount || 0), 0);
  return {
    ran: ran.length,
    won: won.length,
    conversion: ran.length ? Math.round((won.length / ran.length) * 100) : null,
    sold: soldJobs.reduce((s, j) => s + jobTotal(j), 0),
    collected,
  };
}
