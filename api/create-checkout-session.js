// Vercel serverless function. Reads the Stripe secret key from the
// STRIPE_SECRET_KEY environment variable — never hardcode it here.
// Calls the Stripe REST API directly (no "stripe" npm package) to keep
// this repo dependency-free, matching the rest of the site.

const MIN_PLN = 5;
const MAX_PLN = 50000;

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) {
    return res.status(500).json({ error: "Payment configuration missing" });
  }

  const amountPln = Number(req.body?.amount);
  if (!Number.isFinite(amountPln) || amountPln < MIN_PLN || amountPln > MAX_PLN) {
    return res.status(400).json({ error: "Invalid amount" });
  }

  const amountGrosze = Math.round(amountPln * 100);
  const origin = req.headers.origin || `https://${req.headers.host}`;

  const params = new URLSearchParams();
  params.append("mode", "payment");
  params.append("success_url", `${origin}/?donation=success`);
  params.append("cancel_url", `${origin}/?donation=cancelled`);
  params.append("payment_method_types[0]", "card");
  params.append("payment_method_types[1]", "blik");
  params.append("line_items[0][price_data][currency]", "pln");
  params.append("line_items[0][price_data][product_data][name]", "Darowizna dla Fundacji Praktyk Twórczych ROBIMY!");
  params.append("line_items[0][price_data][unit_amount]", String(amountGrosze));
  params.append("line_items[0][quantity]", "1");

  try {
    const stripeResponse = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params.toString(),
    });
    const session = await stripeResponse.json();
    if (!stripeResponse.ok) {
      return res.status(502).json({ error: session.error?.message || "Stripe error" });
    }
    return res.status(200).json({ url: session.url });
  } catch {
    return res.status(500).json({ error: "Payment session could not be created" });
  }
}
