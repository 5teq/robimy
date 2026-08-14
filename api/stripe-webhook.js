// Vercel serverless function. Receives Stripe webhook events for
// completed Checkout Sessions and sends a notification email via
// Resend. Verifies the Stripe-Signature header manually with Node's
// built-in crypto (no "stripe" npm package), matching the rest of
// this repo's zero-dependency approach.
//
// Register this endpoint in the Stripe Dashboard (Developers > Webhooks)
// pointing at https://<your-domain>/api/stripe-webhook, listening for
// the "checkout.session.completed" event, then put the signing secret
// it gives you into the STRIPE_WEBHOOK_SECRET environment variable.

import crypto from "node:crypto";
import { sendEmail } from "./_lib/resend.js";

// No Next.js here, so the "bodyParser: false" config convention does
// not apply — this is a plain Vercel Node function, where `req` is
// still the raw http.IncomingMessage stream. As long as we read it
// ourselves (below) before anything else touches it, we get the exact
// raw bytes Stripe signed, which is what signature verification needs.

const NOTIFY_TO = "fundacjarobimy@gmail.com";

async function readRawBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks);
}

function isValidStripeSignature(rawBody, header, secret) {
  if (!header) return false;
  const parts = Object.fromEntries(
    header.split(",").map(part => {
      const [key, value] = part.split("=");
      return [key, value];
    })
  );
  const timestamp = parts.t;
  const signature = parts.v1;
  if (!timestamp || !signature) return false;

  const signedPayload = `${timestamp}.${rawBody}`;
  const expected = crypto.createHmac("sha256", secret).update(signedPayload, "utf8").digest("hex");

  const expectedBuffer = Buffer.from(expected, "hex");
  const providedBuffer = Buffer.from(signature, "hex");
  if (expectedBuffer.length !== providedBuffer.length) return false;
  return crypto.timingSafeEqual(expectedBuffer, providedBuffer);
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).end();
  }

  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    return res.status(500).json({ error: "Webhook not configured" });
  }

  const rawBody = await readRawBody(req);
  const rawBodyText = rawBody.toString("utf8");
  const signatureHeader = req.headers["stripe-signature"];

  if (!isValidStripeSignature(rawBodyText, signatureHeader, secret)) {
    return res.status(400).json({ error: "Invalid signature" });
  }

  let event;
  try {
    event = JSON.parse(rawBodyText);
  } catch {
    return res.status(400).json({ error: "Invalid payload" });
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object;
    const amount = ((session.amount_total ?? 0) / 100).toFixed(2);
    const currency = (session.currency || "pln").toUpperCase();
    const donorEmail = session.customer_details?.email || "brak adresu";
    const text = [
      `Kwota: ${amount} ${currency}`,
      `Email darczyńcy: ${donorEmail}`,
      `ID sesji: ${session.id}`,
      `Data: ${new Date().toISOString()}`,
    ].join("\n");

    try {
      await sendEmail({
        to: NOTIFY_TO,
        subject: `Nowa darowizna: ${amount} ${currency}`,
        text,
      });
    } catch {
      // Stripe retries on non-2xx, but a failed notification email
      // shouldn't cause Stripe to think the webhook itself failed.
    }
  }

  return res.status(200).json({ received: true });
}
