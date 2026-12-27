# CLAUDE.md

How this codebase fits together and what to check before changing it.

## Project Snapshot

Niro is an AI chat app that reaches models through OpenRouter, with a curated catalog. People can add their own OpenRouter key, attach files, group chats into projects and connect Gmail, Calendar, Drive, Notion and Slack.

## Commands

```bash
bun run dev          # turbo dev — starts the web app
bun run build        # turbo build
bun run lint         # turbo lint
bun run format       # format the repo with Prettier
bun run format:check # check formatting, as CI does
bun run type-check   # turbo type-check
bun run test         # turbo test (watch mode)
bun run test:run     # turbo test:run (single run)
bash supabase/tests/daily-usage.sh  # concurrent quota tests in disposable PostgreSQL via Docker
bash supabase/tests/chat-privacy.sh  # chat, message and file access rules, same setup
bash supabase/tests/new-project.sh  # table access and live updates on a new Supabase project, same setup
bash supabase/tests/billing.sh  # customer ownership and Premium permissions, same setup
```

## Tech Stack

- Next.js 15 (App Router) with React 19
- Vercel AI SDK v6 (`ai` package) with OpenRouter
- Supabase (auth, storage, realtime subscriptions)
- TanStack Query + React Context providers
- Tailwind CSS v4, Vercel UI SDK

## Repository Map

```
apps/
└── web/                # Next.js app (Vercel deploy target)
    ├── app/            # App Router routes + API routes
    ├── components/     # shared UI (UI SDK components)
    ├── lib/            # state stores, supabase clients, models, tools, auth
    ├── public/
    ├── __tests__/
    └── package.json

packages/
└── shared/             # @niro/shared — types + constants consumed by the web app
    └── src/
        ├── database.types.ts
        ├── models/types.ts
        └── config/limits.ts

docs/                   # connectors guide and README images
supabase/               # Supabase migrations
turbo.json              # pipeline config
package.json            # workspace root
tsconfig.base.json
```

## Key Patterns

### Provider Hierarchy

`app/(app)/layout.tsx` nests them in this order:

```text
MotionConfigProvider > TanstackQueryProvider > UserProvider > ModelProvider >
ChatsProvider > ActiveChatProvider > UserPreferencesProvider > SidebarProvider
```

The root layout owns ThemeProvider.

### Chat Flow

1. Client sends message via `app/api/chat/route.ts`
2. Route validates the request, resolves chat history and checks usage
3. Uses AI SDK `streamText()` with model from `lib/models/`
4. Tools (Exa, Composio connectors) are conditionally enabled based on user settings
5. Response streams back via `toUIMessageStreamResponse()`. After the stream finishes, the server saves the conversation and runs eligible memory and title updates.

### UI components

- Use the installed UI SDK skill at `node_modules/@ui-sdk/core/skills/ui-sdk/SKILL.md` and start with `node_modules/@ui-sdk/react/docs/llms.txt`.
- Import unstyled parts from their `@ui-sdk/react/<component>` entry; keep app styling in `components/ui`.
- Use `render` for composition and `onValueChange` for controlled text fields. Read the component's bundled docs before changing its behavior.
- For a custom primitive, search `node_modules/@ui-sdk/react/docs/core.md` by heading and read `rendering.md` alongside it.

### State Management

- Providers in `lib/*/provider.tsx` expose hooks (e.g., `useChats()`, `useUser()`)
- TanStack Query caches chat lists and user profiles. The server loads messages from Supabase.
- Realtime updates via Supabase subscriptions

### Model Configuration

Model policy and upstream metadata are separate:

- `packages/shared/src/models/config.ts` owns enabled IDs, defaults, recommendations, and Niro free-tier access.
- `apps/web/lib/models/index.ts` fetches and validates OpenRouter metadata through Next.js's persistent Data Cache, with hourly revalidation.
- `apps/web/lib/models/catalog.ts` maps upstream metadata and filters unavailable or expired models. Both the chat API and model picker use it.
- `/api/models` refreshes metadata for open sessions. Failed revalidation preserves the last valid cache; a cold failure returns an error.
- Model IDs use the `openrouter:<author>/<model>` format. Free-tier access is Niro policy and is independent of upstream pricing.
- `bun run catalog:check` compares OpenRouter with the reviewed snapshot. The daily workflow manages one issue and stays quiet when findings are unchanged.
- After reviewing new models or base token price changes, run `bun run catalog:baseline` and commit the generated snapshot. Keep this audit snapshot separate from runtime model policy.

## Code Philosophy

- Always use the framework's built-in solution before reaching for a library
- Prefer the simplest implementation that works — three lines of repeated code over a premature abstraction
- When in doubt, check the official docs (Next.js, AI SDK, Supabase) for the canonical way

## Simplification Principles

- Question every abstraction — is it earning its complexity?
- Inline over indirection when the code is only used once
- Delete dead code immediately, don't comment it out

## Standards

### React/Next.js

- Server components by default; add `'use client'` only when needed
- Use existing hooks from providers instead of creating new ones
- Follow Vercel React/Next.js best practices

### Code Style

- ESLint extends `next/core-web-vitals` and `next/typescript`
- Unused variables prefixed with underscore (`argsIgnorePattern: "^_"`)
- No trailing commas on single-line objects

### Avoid

Never add:

- Comments that restate code (e.g., `// increment counter`)
- Defensive checks in validated codepaths (e.g., `if (!user) return` after middleware validation)
- Try/catch blocks that just rethrow
- Casts to `any` to bypass type errors
- `@ts-ignore` without strong justification
- Docstrings for obvious functions
- Feature flags for simple changes

### Error Handling

- Use early returns, not nested conditionals
- Let errors propagate to boundaries; don't wrap everything in try/catch
- Match existing error handling patterns in surrounding code

### TypeScript

- Precise types, minimal `any`
- Explicit return types on exported functions
- Type guards preferred over casting

## Critical Implementation Details

### Adding Models

1. Verify the exact ID, chat endpoint support, and current pricing against `https://openrouter.ai/api/v1/models`.
2. Add the ID to `NIRO_MODELS` in `packages/shared/src/models/config.ts`. Set `free` and `recommended` deliberately.
3. Keep chat and title defaults enabled and eligible for Niro's free tier.
4. Run the catalog, cache, model-store, selector, and chat-input tests. Verify streaming and advertised capabilities before promotion.

Do not copy prices or capability flags into config. Do not infer license terms from a provider name or a Hugging Face ID. Existing chats retain their selected IDs; unavailable selections require an explicit replacement.

### Optional features

`getFeatures()` in `apps/web/lib/features.ts` decides which optional features are on from the server's keys. The app layout passes the result to the client, where `useUser().features` hides controls that wouldn't work. API routes still check for the key themselves.

### Daily limits and uploads

- The limits are in `packages/shared/src/config/limits.ts`. `consume_daily_usage` counts messages, images, uploads and voice recordings, and `release_daily_usage` gives one back when the work fails.
- `storeChatFile` opens a `chat_attachments` record with the service role, stores the file with the signed-in user's client, then closes the record. Storage policies refuse files that have no open record, and owners can't see an open one, so people can't upload around the limits.
- The `chat-attachments` bucket sets the size limit and file types as well. Change them in a migration together with `packages/shared/src/uploads`.

### Database Changes

- Use Supabase migrations for schema changes
- Update types in `packages/shared/src/database.types.ts`
- Run `supabase gen types` after schema changes
- New Supabase projects give the app no access to new tables. Grant each role only what its policies allow, in the migration that creates the table.
- Quotas use server-only database functions, which need `SUPABASE_SERVICE_ROLE_KEY` on the server.
- When a migration has to go out before or after the web release that uses it, say which in its first comment.
- Shared chats are read on the server in `app/share/[chatId]`, never through a public read policy. Pass its client components only what the page shows.
- Files in the private `chat-attachments` bucket belong to the user who uploaded them. Use the signed-in user's client, not the service role, so storage policies enforce that.

### Environment Variables

Required in `apps/web/.env.local`:

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SERVICE_ROLE_KEY=
OPENROUTER_API_KEY=
ENCRYPTION_KEY=
```

Optional for features:

```
EXA_API_KEY=              # Web search
OPENAI_API_KEY=           # Image generation
MEM0_API_KEY=             # Memory
COMPOSIO_API_KEY=         # Connectors. See docs/CONNECTORS.md
STRIPE_SECRET_KEY=        # Payments, with STRIPE_WEBHOOK_SECRET and STRIPE_PRICE_ID. See INSTALL.md
NIRO_OFFICIAL=            # niro.chat only. Loads its Termly cookie banner
```
