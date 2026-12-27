import { toast as showToast } from "@ui-sdk/react/toast"

type Notice = {
  title: string
  description?: string
  status?: "error" | "info" | "success" | "warning"
  button?: { label: string; onClick: () => void }
}

export function toast({ title, description, status, button }: Notice): void {
  showToast(title, {
    description,
    type: status,
    action: button && { label: button.label, onAction: button.onClick },
  })
}
