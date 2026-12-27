import { API_ROUTE_CHAT } from "@/lib/routes"
import { DefaultChatTransport, type UIMessage } from "ai"

export function createChatTransport() {
  return new DefaultChatTransport<UIMessage>({
    api: API_ROUTE_CHAT,
    prepareSendMessagesRequest({ messages, body, trigger, messageId }) {
      return {
        body: {
          ...body,
          message: messages[messages.length - 1],
          trigger,
          messageId,
        },
      }
    },
  })
}
