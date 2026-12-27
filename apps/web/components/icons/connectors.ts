import type { ConnectorToolkit } from "@/lib/connectors/definitions"
import { Calendar } from "@phosphor-icons/react"
import GmailIcon from "./gmail"
import GoogleDriveIcon from "./google-drive"
import NotionIcon from "./notion"
import SlackIcon from "./slack"

export const CONNECTOR_ICONS: Record<
  ConnectorToolkit,
  React.ComponentType<React.SVGProps<SVGSVGElement>>
> = {
  gmail: GmailIcon,
  googlecalendar: Calendar,
  googledrive: GoogleDriveIcon,
  notion: NotionIcon,
  slack: SlackIcon,
}
