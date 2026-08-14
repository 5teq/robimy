// Vercel serverless function. Replaces the old mailto: link for the
// Partnership / Volunteering forms with a server-side send via Resend,
// so submission works even for visitors without a configured mail app.

import { sendEmail } from "./_lib/resend.js";

const NOTIFY_TO = "fundacjarobimy@gmail.com";
const MAX_FIELD_LENGTH = 4000;
const MAX_FIELDS = 20;

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { kind, fields } = req.body || {};
  if (!["partnership", "volunteering"].includes(kind) || !fields || typeof fields !== "object") {
    return res.status(400).json({ error: "Invalid submission" });
  }

  const entries = Object.entries(fields)
    .slice(0, MAX_FIELDS)
    .filter(([, value]) => typeof value === "string" && value.trim())
    .map(([key, value]) => [String(key).slice(0, 200), String(value).slice(0, MAX_FIELD_LENGTH)]);

  if (!entries.length) {
    return res.status(400).json({ error: "Empty submission" });
  }

  const subjectKind = kind === "partnership" ? "Partnerstwo" : "Wolontariat";
  const text = entries.map(([key, value]) => `${key}: ${value}`).join("\n\n");

  try {
    await sendEmail({
      to: NOTIFY_TO,
      subject: `${subjectKind} — formularz ze strony ROBIMY!`,
      text,
    });
    return res.status(200).json({ ok: true });
  } catch {
    return res.status(502).json({ error: "Could not send the message" });
  }
}
