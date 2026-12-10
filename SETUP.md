# Chess Coach — course, AI tutor and payments setup

The website (GitHub Pages) is public, so **no secret key ever goes in the website code**.
Secrets live only in Supabase, where the server functions in `supabase/functions/` use them.

How it fits together:

```
Student's browser ──(login token)──► Supabase function "tutor" ──(your Claude API key)──► Claude Haiku 5.5
                 ──────────────────► Supabase function "billing" ──(Stripe secret key)──► Stripe Checkout / Portal
Stripe ──(signed webhook)──────────► Supabase function "stripe-webhook" ──► refills credits each paid month
```

Money safety:
- Each student has credits (1 credit = 1 tutor reply). Credits can only be changed by the server.
- Free accounts get 50 credits once. Paid accounts get `PLAN_CREDITS` (default 2,000) each time Stripe confirms a monthly payment. Unused credits do not roll over.
- Every reply is capped (700 tokens out, 24 messages / 24,000 characters in), and students are limited to 10 messages a minute.
- `MONTHLY_BUDGET_USD` (default 25) pauses the tutor for everyone if this month's total AI cost reaches it. Also set a spend limit in the Claude Console.
- The Claude API is billed separately from any Claude.ai subscription; it never touches your Claude chat plan.

## 1. Supabase (database + accounts)
1. supabase.com → your project → **SQL Editor** → New query → paste `supabase/migrations/001_course_billing.sql` → **Run**.
2. **Project Settings → API**: copy the **anon / public** key and put it in `index.html` (`SUPABASE_ANON_KEY`). The project URL is already set.
3. **Authentication → URL Configuration**: Site URL = `https://duckduck.github.io/chess-choach/`.

## 2. Claude API key (the tutor's brain)
1. platform.claude.com → sign up → **Billing**: add a payment method and buy a small amount of credit (e.g. $5).
2. **Limits**: set a monthly spend limit you are comfortable with.
3. **API Keys** → Create key. Copy it (starts with `sk-ant-`). Do not share it anywhere else.

## 3. Stripe (subscriptions)
1. stripe.com → create an account (owner must be 18+), complete business details and payout bank.
2. **Product catalog** → Add product "Chess Coach Monthly" → recurring price **$7.99 / month**. Copy the **price ID** (starts with `price_`).
3. **Developers → API keys**: copy the **Secret key** (`sk_live_...`, or `sk_test_...` while testing).
4. **Settings → Billing → Customer portal**: turn it on (lets students cancel or update cards).
5. **Developers → Webhooks** → Add endpoint:
   - URL: `https://lobevnuokyvhgcejdznh.supabase.co/functions/v1/stripe-webhook`
   - Events: `checkout.session.completed`, `invoice.paid`, `customer.subscription.updated`, `customer.subscription.deleted`
   - Copy the **Signing secret** (`whsec_...`).

Tip: build everything in Stripe **Test mode** first and pay with card `4242 4242 4242 4242`, then repeat steps 2-5 in live mode.

## 4. Supabase functions + secrets
Supabase → **Edge Functions**:
1. Create function `tutor` → paste `supabase/functions/tutor/index.ts` → Deploy.
2. Create function `billing` → paste `supabase/functions/billing/index.ts` → Deploy.
3. Create function `stripe-webhook` → paste `supabase/functions/stripe-webhook/index.ts` → Deploy → open its settings and turn **Verify JWT OFF** (Stripe signs its calls instead).
4. **Edge Functions → Secrets** → add:

| Name | Value |
|---|---|
| `ANTHROPIC_API_KEY` | your Claude API key |
| `MONTHLY_BUDGET_USD` | e.g. `25` |
| `STRIPE_SECRET_KEY` | Stripe secret key |
| `STRIPE_PRICE_ID` | the `price_...` ID |
| `STRIPE_WEBHOOK_SECRET` | the `whsec_...` signing secret |
| `PLAN_CREDITS` | `2000` |
| `SITE_URL` | `https://duckduck.github.io/chess-choach/` |

## Changing things later
- Course units: edit `supabase/curriculum.json`, run `python3 supabase/build.py`, redeploy `tutor`, push the site.
- Price shown on the site: `PRICE_LABEL` / `PLAN_MSGS` at the top of `course.js` (and the Stripe price + `PLAN_CREDITS`).

## Credits
The tutor's teaching method is adapted from Jane Street's `socratic-tutor` agent skill
(https://github.com/janestreet/agent_skills), MIT License, Copyright (c) Jane Street.
