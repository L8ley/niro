# Contributing

Bug reports and pull requests are welcome. For a larger change, open an issue first so we can agree on the approach. Please follow the [code of conduct](CODE_OF_CONDUCT.md).

Follow the [setup guide](INSTALL.md) to run Niro. The app is in `apps/web`, and the types, limits and model list it shares are in `packages/shared`. [CLAUDE.md](CLAUDE.md) describes how the code fits together, for people and coding agents.

## Use a local database

You can work without a hosted Supabase project or Google sign-in. Install Docker and the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started), then run this from the repository root.

```bash
supabase start
supabase status
```

Copy the API URL, publishable key and secret key into `apps/web/.env.local`. You still need an OpenRouter key and an `ENCRYPTION_KEY`.

Run `bun run dev`, open [localhost:3000/auth](http://localhost:3000/auth) and ask for a sign-in link. The email arrives in the local inbox at [localhost:54324](http://localhost:54324). The email form only appears in development.

## Before you open a pull request

```bash
bun run format
bun run lint
bun run type-check
bun run test:run
```

If you change the database, add a migration in `supabase/migrations` and run the tests in `supabase/tests`. They need Docker and use a throwaway database.

```bash
bash supabase/tests/new-project.sh
bash supabase/tests/chat-privacy.sh
bash supabase/tests/daily-usage.sh
bash supabase/tests/billing.sh
```

CI runs all of these and a production build.

## Models

Enabled models are listed in `packages/shared/src/models/config.ts`. Names, prices and features come from OpenRouter while the app runs, so don't copy them into the config.

`bun run catalog:check` compares OpenRouter with the last reviewed snapshot. It reports new models from providers Niro already offers, enabled models that are missing or expire within 30 days, and higher base token prices. A daily workflow runs the same check and keeps one issue up to date.

After reviewing the changes, run `bun run catalog:baseline` and commit the new snapshot. This doesn't enable any models.
