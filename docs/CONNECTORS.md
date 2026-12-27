# Connectors

Connectors let people ask about their Gmail, Google Calendar, Google Drive, Notion and Slack. They run through [Composio](https://composio.dev). When someone asks "what's on my calendar tomorrow?", the model calls the service at that moment with their account. Niro doesn't copy or index anything, and it only gives the model tools that read.

## Set up

1. Create a Composio account and copy your API key.
2. In Composio, create an auth config for each service you want: `gmail`, `googlecalendar`, `googledrive`, `notion` or `slack`. Composio's own OAuth apps are enough to start. Use your own client IDs in production.
3. Add the key and the auth config IDs to `apps/web/.env.local`.

```bash
COMPOSIO_API_KEY=
COMPOSIO_AUTH_CONFIG_GMAIL=ac_...
COMPOSIO_AUTH_CONFIG_GOOGLECALENDAR=ac_...
COMPOSIO_AUTH_CONFIG_GOOGLEDRIVE=ac_...
COMPOSIO_AUTH_CONFIG_NOTION=ac_...
COMPOSIO_AUTH_CONFIG_SLACK=ac_...
```

A service without an auth config doesn't appear in Niro.

## How it works

Composio stores the connections. Niro asks it which accounts are active and keeps no copy. Supabase only stores the Composio session ID for each chat.

- `GET /api/connectors` lists the person's active accounts.
- `POST /api/connectors` starts a connection and sends the person to Composio's sign-in page. The callback brings them back to settings.
- `DELETE /api/connectors?connectionId=...` checks that the account belongs to the person, then removes it from Composio.
- `/api/chat` creates or reuses the chat's Composio session with the services the person has left on. Only tools tagged `readOnlyHint` are available. Ten common tools load up front, and the model finds the rest through Composio's search.

The code is in `apps/web/lib/tools/connectors.ts` and `apps/web/app/api/connectors`. The settings screen is `apps/web/app/components/layout/settings/connections/connectors.tsx`.

## Add a service

1. Add its slug to `CONNECTOR_TOOLKITS` in `apps/web/lib/connectors/definitions.ts`. The type check then asks for its entry in `CONNECTORS` and its icon in `apps/web/components/icons/connectors.ts`.
2. Create the auth config in Composio and set `COMPOSIO_AUTH_CONFIG_<SLUG>`, with the slug in uppercase. Add the name to `turbo.json` and `apps/web/.env.example`.
