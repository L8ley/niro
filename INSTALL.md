# Run your own Niro

To run Niro on your computer with a local database, follow [Contributing](CONTRIBUTING.md#use-a-local-database) instead.

You need [Bun](https://bun.sh), the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started), a [Supabase](https://supabase.com) project, a Google Cloud project for sign-in and an [OpenRouter key](https://openrouter.ai/settings/keys).

## 1. Get the code

```bash
git clone https://github.com/L8ley/niro.git
cd niro
bun install
cp apps/web/.env.example apps/web/.env.local
```

## 2. Add the required keys

Fill in the first section of `apps/web/.env.local`.

| Name                                   | Where to find it                                           |
| -------------------------------------- | ---------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | Your Supabase project's API settings                       |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Your Supabase project's API keys                           |
| `SUPABASE_SERVICE_ROLE_KEY`            | The secret key on the same page. Keep it on the server.    |
| `OPENROUTER_API_KEY`                   | [OpenRouter settings](https://openrouter.ai/settings/keys) |
| `ENCRYPTION_KEY`                       | Run `openssl rand -base64 32`                              |

`ENCRYPTION_KEY` protects the API keys people save in Niro. Back it up and use the same one everywhere you run the app. If you lose it, saved keys can't be read again.

## 3. Set up the database

```bash
supabase link --project-ref your-project-ref
supabase db push
```

This creates the tables, their access rules and a private storage bucket for attachments. Keep that bucket private.

## 4. Turn on Google sign-in

1. In Google Cloud, create an OAuth client for a web application. Add `https://your-project-ref.supabase.co/auth/v1/callback` as an authorized redirect URI.
2. In Supabase, open the Google provider under Authentication. Turn it on and paste the client ID and secret.
3. In Supabase's URL configuration, add `http://localhost:3000/auth/callback` to the redirect URLs. Add the same path on your own domain when you deploy.

Leave anonymous sign-ins off.

## 5. Start it

```bash
bun run dev
```

Open [localhost:3000](http://localhost:3000).

## Optional features

Each one turns on when you add its key to `apps/web/.env.local`. Niro hides the ones you leave out.

| Feature                                  | Settings                                                           |
| ---------------------------------------- | ------------------------------------------------------------------ |
| Images                                   | `OPENAI_API_KEY`                                                   |
| Web search                               | `EXA_API_KEY`                                                      |
| Memory                                   | `MEM0_API_KEY`                                                     |
| Gmail, Calendar, Drive, Notion and Slack | `COMPOSIO_` settings. See [Connectors](docs/CONNECTORS.md).        |
| Paid plan                                | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` and `STRIPE_PRICE_ID` |

### Stripe billing

Leave all three settings blank to run without payments. Free access and personal OpenRouter keys still work. Keep all three settings on the server. Use a separate database and Stripe sandbox for testing. Niro accepts live keys only when `VERCEL_ENV=production`.

1. In Stripe, create a flat monthly recurring price for Niro Premium at $15 USD. Copy its `price_...` ID into `STRIPE_PRICE_ID`. Checkout checks the amount against `PREMIUM_PRICE` in `packages/shared/src/config/limits.ts`. The $25 comparison price is display only. To charge a different amount later, add a new price to the same Stripe product, then update both settings. Existing subscribers keep Premium at the price they signed up for.
2. [Create a restricted sandbox key](https://docs.stripe.com/keys) for `STRIPE_SECRET_KEY`. Allow read access to Prices and Subscriptions and write access to Customers, Checkout Sessions and the Customer Portal.
3. If you use [Managed Payments](https://docs.stripe.com/payments/managed-payments/update-checkout), enable it in Stripe, choose an eligible product tax code and set `STRIPE_MANAGED_PAYMENTS=true`. Stripe handles tax and local currency conversion. Set the price to exclude tax, because Niro then shows it as "plus tax". The default is standard Checkout in USD, even if your Stripe account turns on Managed Payments by default.
4. [Configure the customer portal](https://docs.stripe.com/customer-management/configure-portal) for payment method updates and cancellation at the end of the billing period. Leave plan and quantity changes off. Activate the portal link, then [limit customers to one subscription](https://docs.stripe.com/payments/checkout/limit-subscriptions) and direct existing subscribers to the portal.
5. Create a [snapshot webhook](https://docs.stripe.com/webhooks) for your account at `https://your-domain/api/stripe/webhook`. Set `STRIPE_WEBHOOK_SECRET` to that endpoint's signing secret. Subscribe to these events.
   - `checkout.session.completed` and `customer.deleted`
   - `customer.subscription.created`, `customer.subscription.updated` and `customer.subscription.deleted`
   - `customer.subscription.paused` and `customer.subscription.resumed`

For localhost, sign in to the same sandbox with the [Stripe CLI](https://docs.stripe.com/cli/listen). The CLI needs its own login because the app key can't start a listener. Use the listener's signing secret for `STRIPE_WEBHOOK_SECRET` while testing locally.

```bash
stripe login
stripe listen --all-snapshot --events-from @self --forward-to localhost:3000/api/stripe/webhook
```

Restart Niro. Sign in, open Settings, upgrade with a [test card](https://docs.stripe.com/testing) and check that Premium appears. Use Manage subscription to cancel. Access stays on through a scheduled cancellation and ends when no active or trialing subscription remains for the configured price's product. A redirect alone never grants access.

## Make it yours

Before you let other people in, change the name, domain, support email, terms and privacy links in `packages/shared/src/config/limits.ts`. They point to niro.chat. The daily limits are in the same file.

Choose which models people can use, and which are free, in `packages/shared/src/models/config.ts`. Other models need the person's own OpenRouter key or the paid plan.

## Deploy

On Vercel, import your repository, set the root directory to `apps/web` and add the same settings.

To run it on your own server:

```bash
bun run build
cd apps/web
bun run start
```
