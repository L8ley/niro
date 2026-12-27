export type SuggestionIconName =
  | "notepad"
  | "magnifying-glass"
  | "file-text"
  | "code"
  | "paint-brush"
  | "book-open-text"
  | "calendar"

type SuggestionTopic = {
  label: string
  icon: SuggestionIconName
  /** The words every prompt in `items` begins with. */
  highlight: string
  items: string[]
}

export const SUGGESTIONS: SuggestionTopic[] = [
  {
    label: "Writing",
    icon: "notepad",
    highlight: "Draft",
    items: [
      "Draft a polite reminder about a late invoice",
      "Draft a cover letter for a career change",
      "Draft a short toast for my sister's wedding",
      "Draft a thank-you note to my kid's teacher",
    ],
  },
  {
    label: "Research",
    icon: "magnifying-glass",
    highlight: "Find",
    items: [
      "Find this week's biggest science stories",
      "Find recent reviews of quiet dishwashers",
      "Find the visa rules for two weeks in Japan",
      "Find grants that small nonprofits can apply for",
    ],
  },
  {
    label: "Files",
    icon: "file-text",
    highlight: "Read my",
    items: [
      "Read my PDF and list the key points",
      "Read my lease and flag anything unusual",
      "Read my spending CSV and total it by category",
      "Read my meeting notes and pull out the to-dos",
    ],
  },
  {
    label: "Code",
    icon: "code",
    highlight: "Help me",
    items: [
      "Help me write a JavaScript palindrome checker",
      "Help me understand an error message",
      "Help me rename a folder of photos with Python",
      "Help me speed up a slow SQL query",
    ],
  },
  {
    label: "Design",
    icon: "paint-brush",
    highlight: "Design",
    items: [
      "Design a clean dashboard layout",
      "Design a logo for a weekend hiking club",
      "Design a color palette for a small bakery",
      "Design a one-page flyer for a yard sale",
    ],
  },
  {
    label: "Learning",
    icon: "book-open-text",
    highlight: "Explain",
    items: [
      "Explain how vaccines work in plain words",
      "Explain why the sky turns red at sunset",
      "Explain compound interest with an example",
      "Explain the rules of cricket to a beginner",
    ],
  },
  {
    label: "Planning",
    icon: "calendar",
    highlight: "Plan",
    items: [
      "Plan three days in Lisbon on a budget",
      "Plan five quick vegetarian dinners",
      "Plan a first month of running for a beginner",
      "Plan a birthday party for twelve kids",
    ],
  },
]
