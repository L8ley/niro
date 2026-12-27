# Niro

Niro lets a user hold Chats with AI models and optional connected data.

## Language

**Chat**:
A persisted conversation between a user and an AI model, including its messages and settings.
_Avoid_: Conversation record, thread

**Active Chat**:
The persisted Chat currently selected in the application shell. A Chat session may exist before it has an Active Chat.
_Avoid_: Current session, selected conversation

**Chat session**:
The user's active interaction, which may begin before its Chat is persisted and later bind to that Chat. A Project association does not create a different kind of Chat session.
_Avoid_: Project Chat session, draft Chat
