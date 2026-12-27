<a href="https://www.niro.chat">
  <img src="docs/images/niro.jpg" width="100%" alt="Niro. Every model, one conversation. A mountain landscape painting comes into focus out of a grid of squares.">
</a>

<p align="center">
  <a href="https://www.niro.chat"><strong>Open Niro</strong></a>
  &nbsp;·&nbsp;
  <a href="INSTALL.md">Run your own</a>
  &nbsp;·&nbsp;
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

**Niro is an open source chat app for models from OpenAI, Anthropic, Google, DeepSeek and others.** Switch models in the middle of a conversation and keep every chat in one place.

Attach images, PDFs, CSVs and text files, or group chats into projects that share files and instructions. Niro can search the web, make images, take voice input and remember what you tell it.

Connect Gmail, Google Calendar, Google Drive, Notion or Slack to ask about your own work. Niro can read from them but can't send or change anything.

Use the daily free allowance or add your own [OpenRouter](https://openrouter.ai) key. Keys are encrypted before they're saved.

## Run your own

You need [Bun](https://bun.sh), a [Supabase](https://supabase.com) project and an [OpenRouter key](https://openrouter.ai/settings/keys).

```bash
git clone https://github.com/L8ley/niro.git
cd niro
bun install
cp apps/web/.env.example apps/web/.env.local
```

The [setup guide](INSTALL.md) covers the keys, the database and Google sign-in. Web search, images, memory, connectors and payments are optional.

Niro is built with [Next.js](https://nextjs.org), the [AI SDK](https://ai-sdk.dev), [Supabase](https://supabase.com) and [UI SDK](https://ui-sdk.dev).

---

[Apache 2.0 license](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)
