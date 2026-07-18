// Outbound email via the Resend REST API. No SDK dependency — it's one
// authenticated fetch. Sending is a no-op (returning 0 / null) until
// RESEND_API_KEY is set, so local dev and the demo run without keys.

const FROM = process.env.EMAIL_FROM || "Bronco Plumbing <newsletter@broncoplumbingdfw.com>";

export const emailEnabled = () => Boolean(process.env.RESEND_API_KEY);

async function resend(path, payload) {
  const res = await fetch(`https://api.resend.com${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Resend ${res.status}: ${detail.slice(0, 300)}`);
  }
  return res.json();
}

// RFC 8058 one-click headers: Gmail/Yahoo render their native Unsubscribe
// button and POST to /api/unsubscribe without the customer opening the page.
export function unsubHeaders(unsubscribePostUrl) {
  return {
    "List-Unsubscribe": `<${unsubscribePostUrl}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}

export async function sendEmail({ to, subject, html, text, headers }) {
  if (!emailEnabled()) return null;
  return resend("/emails", { from: FROM, to: [to], subject, html, text, headers });
}

// Batch endpoint takes up to 100 messages per call. Sends chunk-by-chunk and
// keeps going if one chunk fails (e.g. free-tier daily cap), returning how
// many messages were actually accepted.
export async function sendBatch(messages) {
  if (!emailEnabled() || !messages.length) return 0;
  let sent = 0;
  for (let i = 0; i < messages.length; i += 100) {
    const chunk = messages.slice(i, i + 100).map((m) => ({ from: FROM, ...m, to: [m.to] }));
    try {
      await resend("/emails/batch", chunk);
      sent += chunk.length;
    } catch (e) {
      console.error("newsletter batch failed:", e?.message);
    }
  }
  return sent;
}

/* ---------- templates ---------- */

const esc = (s) =>
  String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Plain-text body → paragraphs. Emails render on a light background (dark-mode
// clients invert on their own); the accent matches the app's blue brand.
function layout({ heading, paragraphs, unsubscribeUrl }) {
  return `<!doctype html>
<html><body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <div style="max-width:560px;margin:0 auto;padding:32px 16px;">
    <div style="background:#ffffff;border-radius:14px;padding:32px 28px;border:1px solid #e2e8f0;">
      <p style="margin:0 0 20px;font-size:13px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#2196f3;">Bronco Plumbing</p>
      <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#0f172a;">${esc(heading)}</h1>
      ${paragraphs.map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#334155;">${esc(p)}</p>`).join("")}
    </div>
    <p style="margin:20px 8px 0;font-size:12px;line-height:1.6;color:#94a3b8;text-align:center;">
      Bronco Plumbing &middot; Dallas&ndash;Fort Worth, TX<br/>
      You're getting this because you joined our list at a service visit or checkout.<br/>
      <a href="${esc(unsubscribeUrl)}" style="color:#64748b;">Unsubscribe with one tap</a>
    </p>
  </div>
</body></html>`;
}

export function newsletterEmail({ subject, body, unsubscribeUrl }) {
  const paragraphs = String(body || "").split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  return {
    subject,
    html: layout({ heading: subject, paragraphs, unsubscribeUrl }),
    text: `${body}\n\n—\nBronco Plumbing · Dallas–Fort Worth, TX\nUnsubscribe: ${unsubscribeUrl}`,
  };
}

export function welcomeEmail({ unsubscribeUrl }) {
  const paragraphs = [
    "Thanks for joining the Bronco Plumbing list — you're in.",
    "Expect the occasional email with seasonal maintenance reminders, honest tips to avoid expensive surprises, and the odd deal for folks on this list. No spam, no daily blasts.",
    "Need a plumber in the meantime? Just reply to this email or give us a call.",
  ];
  return {
    subject: "You're on the list — welcome to Bronco Plumbing",
    html: layout({ heading: "Welcome aboard 🤠", paragraphs, unsubscribeUrl }),
    text: `${paragraphs.join("\n\n")}\n\n—\nBronco Plumbing · Dallas–Fort Worth, TX\nUnsubscribe: ${unsubscribeUrl}`,
  };
}
