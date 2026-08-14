// Shared Resend REST API helper. Underscore-prefixed folder so Vercel
// does not turn this into its own route — only import it from other
// /api functions. Reads RESEND_API_KEY from the environment; never
// hardcode it here.

export async function sendEmail({ to, subject, text }) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    throw new Error("RESEND_API_KEY not configured");
  }
  const from = process.env.RESEND_FROM_EMAIL || "ROBIMY! Website <onboarding@resend.dev>";

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from, to, subject, text }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Resend error ${response.status}: ${body}`);
  }
  return response.json();
}
