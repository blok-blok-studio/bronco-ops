import { NextResponse } from "next/server";
import { readJob } from "@/lib/server/ops";

export const dynamic = "force-dynamic";

// Single job for the customer-facing pages (quote, contract, pay, track).
// Public by design: the job id is the capability. New ids are unguessable
// cuids; the short seed ids carry only sample data.
export async function GET(_req, { params }) {
  const { id } = await params;
  try {
    const data = await readJob(id);
    if (!data) return NextResponse.json({ error: "not found" }, { status: 404 });
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: "database unavailable" }, { status: 503 });
  }
}
