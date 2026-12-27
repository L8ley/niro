export type ActivityLabels = readonly [running: string, done: string]

type ConnectorDefinition = {
  name: string
  description: string
  // Used for any of the connector's tools without its own label below.
  activity: ActivityLabels
  toolActivity: Record<string, ActivityLabels>
  // Exposed to the model directly; Composio's search tools cover the rest.
  // Keep the total across connectors under 20.
  preloadedTools: string[]
}

export const CONNECTOR_TOOLKITS = [
  "gmail",
  "googlecalendar",
  "googledrive",
  "notion",
  "slack",
] as const

export type ConnectorToolkit = (typeof CONNECTOR_TOOLKITS)[number]

export const CONNECTORS: Record<ConnectorToolkit, ConnectorDefinition> = {
  gmail: {
    name: "Gmail",
    description: "Connect your Gmail to search through emails",
    activity: ["Checking your email", "Checked your email"],
    toolActivity: {
      GMAIL_FETCH_EMAILS: ["Searching your email", "Searched your email"],
      GMAIL_FETCH_MESSAGE_BY_MESSAGE_ID: ["Reading an email", "Read an email"],
      GMAIL_FETCH_MESSAGE_BY_THREAD_ID: [
        "Reading an email thread",
        "Read an email thread",
      ],
      GMAIL_GET_ATTACHMENT: ["Fetching an attachment", "Fetched an attachment"],
      GMAIL_GET_CONTACTS: ["Checking your contacts", "Checked your contacts"],
      GMAIL_SEARCH_PEOPLE: [
        "Searching your contacts",
        "Searched your contacts",
      ],
      GMAIL_LIST_LABELS: [
        "Checking your email labels",
        "Checked your email labels",
      ],
    },
    preloadedTools: ["GMAIL_FETCH_EMAILS", "GMAIL_FETCH_MESSAGE_BY_MESSAGE_ID"],
  },
  googlecalendar: {
    name: "Google Calendar",
    description: "Check your schedule and upcoming events",
    activity: ["Checking your calendar", "Checked your calendar"],
    toolActivity: {
      GOOGLECALENDAR_EVENTS_LIST: [
        "Checking your calendar",
        "Checked your calendar",
      ],
      GOOGLECALENDAR_EVENTS_LIST_ALL_CALENDARS: [
        "Checking all your calendars",
        "Checked all your calendars",
      ],
      GOOGLECALENDAR_EVENTS_GET: ["Checking an event", "Checked an event"],
      GOOGLECALENDAR_FIND_EVENT: [
        "Searching your calendar",
        "Searched your calendar",
      ],
      GOOGLECALENDAR_FIND_FREE_SLOTS: ["Finding free time", "Found free time"],
      GOOGLECALENDAR_LIST_CALENDARS: [
        "Listing your calendars",
        "Listed your calendars",
      ],
      GOOGLECALENDAR_GET_CURRENT_DATE_TIME: [
        "Checking the current date",
        "Checked the current date",
      ],
    },
    preloadedTools: [
      "GOOGLECALENDAR_EVENTS_LIST",
      "GOOGLECALENDAR_FIND_FREE_SLOTS",
    ],
  },
  googledrive: {
    name: "Google Drive",
    description: "Search through your Drive documents and files",
    activity: ["Searching your Drive", "Searched your Drive"],
    toolActivity: {
      GOOGLEDRIVE_LIST_FILES: ["Browsing your Drive", "Browsed your Drive"],
      GOOGLEDRIVE_FIND_FILE: ["Searching your Drive", "Searched your Drive"],
      GOOGLEDRIVE_FIND_FOLDER: [
        "Finding a Drive folder",
        "Found a Drive folder",
      ],
      GOOGLEDRIVE_GET_FILE_METADATA: [
        "Checking a Drive file",
        "Checked a Drive file",
      ],
      GOOGLEDRIVE_DOWNLOAD_FILE: [
        "Downloading a Drive file",
        "Downloaded a Drive file",
      ],
      GOOGLEDRIVE_PARSE_FILE: ["Reading a Drive file", "Read a Drive file"],
    },
    preloadedTools: ["GOOGLEDRIVE_FIND_FILE", "GOOGLEDRIVE_PARSE_FILE"],
  },
  notion: {
    name: "Notion",
    description: "Connect your Notion workspace",
    activity: ["Searching your Notion", "Searched your Notion"],
    toolActivity: {
      NOTION_SEARCH_NOTION_PAGE: [
        "Searching your Notion",
        "Searched your Notion",
      ],
      NOTION_GET_PAGE_MARKDOWN: ["Reading a Notion page", "Read a Notion page"],
      NOTION_FETCH_DATABASE: [
        "Checking a Notion database",
        "Checked a Notion database",
      ],
      NOTION_QUERY_DATABASE: [
        "Querying a Notion database",
        "Queried a Notion database",
      ],
      NOTION_FETCH_ROW: ["Reading a Notion entry", "Read a Notion entry"],
    },
    preloadedTools: ["NOTION_SEARCH_NOTION_PAGE", "NOTION_GET_PAGE_MARKDOWN"],
  },
  slack: {
    name: "Slack",
    description: "Search your Slack messages and channels",
    activity: ["Searching your Slack", "Searched your Slack"],
    toolActivity: {
      SLACK_SEARCH_MESSAGES: ["Searching your Slack", "Searched your Slack"],
      SLACK_FETCH_CONVERSATION_HISTORY: [
        "Reading a Slack channel",
        "Read a Slack channel",
      ],
      SLACK_FETCH_MESSAGE_THREAD_FROM_A_CONVERSATION: [
        "Reading a Slack thread",
        "Read a Slack thread",
      ],
      SLACK_FIND_CHANNELS: ["Finding Slack channels", "Found Slack channels"],
      SLACK_FIND_USERS: ["Finding Slack people", "Found Slack people"],
    },
    preloadedTools: [
      "SLACK_SEARCH_MESSAGES",
      "SLACK_FETCH_CONVERSATION_HISTORY",
    ],
  },
}
