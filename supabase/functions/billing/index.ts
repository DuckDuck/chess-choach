// Chess Coach billing (Supabase Edge Function): starts a Stripe Checkout for the monthly
// plan, or opens Stripe's customer portal to manage/cancel it.
//
// Secrets: STRIPE_SECRET_KEY, STRIPE_PRICE_ID (the monthly price, starts with price_),
//          SITE_URL (optional, default https://duckduck.github.io/chess-choach/)

import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import Stripe from "npm:stripe@17.7.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const key = Deno.env.get("STRIPE_SECRET_KEY"), price = Deno.env.get("STRIPE_PRICE_ID");
  if (!key || !price) return json({ error: "not_configured", message: "Payments are not set up yet." }, 503);
  const site = (Deno.env.get("SITE_URL") || "https://duckduck.github.io/chess-choach/").replace(/\/?$/, "/");
  const stripe = new Stripe(key, { httpClient: Stripe.createFetchHttpClient() });
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: who } = await admin.auth.getUser(token);
  if (!who?.user) return json({ error: "login", message: "Please log in again." }, 401);
  const uid = who.user.id;
  const { action } = await req.json().catch(() => ({}));

  await admin.from("billing").upsert({ user_id: uid }, { onConflict: "user_id", ignoreDuplicates: true });
  const { data: b } = await admin.from("billing").select("*").eq("user_id", uid).single();

  try {
    if (action === "portal") {
      if (!b?.stripe_customer_id) return json({ error: "no_customer", message: "You do not have a subscription yet." }, 400);
      const s = await stripe.billingPortal.sessions.create({ customer: b.stripe_customer_id, return_url: site + "#learn" });
      return json({ url: s.url });
    }
    // checkout
    if (b?.plan === "pro" && ["active", "trialing", "past_due"].includes(b?.status)) {
      return json({ error: "already", message: "You already have the monthly plan." }, 400);
    }
    let customer = b?.stripe_customer_id;
    if (!customer) {
      const c = await stripe.customers.create({ email: who.user.email || undefined, metadata: { supabase_user_id: uid } });
      customer = c.id;
      await admin.from("billing").update({ stripe_customer_id: customer, updated_at: new Date().toISOString() }).eq("user_id", uid);
    }
    const s = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer,
      client_reference_id: uid,
      line_items: [{ price, quantity: 1 }],
      subscription_data: { metadata: { supabase_user_id: uid } },
      allow_promotion_codes: true,
      success_url: site + "?paid=1#learn",
      cancel_url: site + "#learn",
    });
    return json({ url: s.url });
  } catch (e) {
    console.error("billing error", e);
    return json({ error: "stripe", message: "Could not open the payment page. Try again." }, 502);
  }
});
