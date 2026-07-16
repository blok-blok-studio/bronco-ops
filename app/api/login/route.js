import { NextResponse } from "next/server";

export async function POST(req) {
  const { passcode } = await req.json();
  const pass = process.env.OPS_PASSCODE || "bronco";
  if (passcode !== pass) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set("bronco-ops-auth", pass, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 90,
    path: "/",
  });
  return res;
}
