// Chess Coach Stripe webhook (Supabase Edge Function).
// Stripe calls this after payments and subscription changes. It is the ONLY place
// credits are refilled, and only after Stripe confirms a real payment.
// Deploy with "Verify JWT" turned OFF (Stripe has no Supabase login; the Stripe signature is checked instead).
//
// Secrets: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET (starts with whsec_),
//          PLAN_CREDITS (messages per paid month, default 2000)

import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import Stripe from "npm:stripe@17.7.0";

const PLAN_CREDITS = Number(Deno.env.get("PLAN_CREDITS") || "2000");

Deno.serve(async (req) => {
  const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY")!, { httpClient: Stripe.createFetchHttpClient() });
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  const sig = req.headers.get("stripe-signature") || "";
  const raw = await req.text();
  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(raw, sig, Deno.env.get("STRIPE_WEBHOOK_SECRET")!, undefined, Stripe.createSubtleCryptoProvider());
  } catch (e) {
    console.error("bad signature", e);
    return new Response("bad signature", { status: 400 });
  }

  const now = new Date().toISOString();
  const byCustomer = (customer: string, patch: Record<string, unknown>) =>
    admin.from("billing").update({ ...patch, updated_at: now }).eq("stripe_customer_id", customer);

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const s = event.data.object as Stripe.Checkout.Session;
        const uid = s.client_reference_id;
        if (uid && s.customer) {
          await admin.from("billing").upsert({ user_id: uid, stripe_customer_id: String(s.customer),
            stripe_subscription_id: s.subscription ? String(s.subscription) : null, updated_at: now }, { onConflict: "user_id" });
        }
        break;
      }
      case "invoice.paid": {
        // A month was paid for: refill to the full monthly amount (unused messages do not roll over).
        const inv = event.data.object as Stripe.Invoice;
        const end = inv.lines?.data?.[0]?.period?.end;
        await byCustomer(String(inv.customer), { plan: "pro", status: "active", credits: PLAN_CREDITS,
          period_end: end ? new Date(end * 1000).toISOString() : null });
        break;
      }
      case "customer.subscription.updated": {
        const sub = event.data.object as Stripe.Subscription;
        const live = ["active", "trialing", "past_due"].includes(sub.status);
        await byCustomer(String(sub.customer), { status: sub.status, stripe_subscription_id: sub.id, ...(live ? {} : { plan: "free", credits: 0 }) });
        break;
      }
      case "customer.subscription.deleted": {
        const sub = event.data.object as Stripe.Subscription;
        await byCustomer(String(sub.customer), { plan: "free", status: "canceled", credits: 0 });
        break;
      }
    }
  } catch (e) {
    console.error("webhook handling error", e);
    return new Response("error", { status: 500 }); // Stripe will retry
  }
  return new Response(JSON.stringify({ received: true }), { headers: { "Content-Type": "application/json" } });
});
