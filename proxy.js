import { NextResponse } from "next/server";

// Crew-only areas. Customer-facing links (quote, contract, pay, track,
// review, book, truck-card) stay open on purpose.
export function proxy(request) {
  const pass = process.env.OPS_PASSCODE || "bronco";
  const cookie = request.cookies.get("bronco-ops-auth")?.value;
  if (cookie === pass) return NextResponse.next();
  const url = new URL("/login", request.url);
  url.searchParams.set("from", request.nextUrl.pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/", "/settings"],
};
