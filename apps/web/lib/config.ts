import {
  SUGGESTIONS as SHARED_SUGGESTIONS,
  type SuggestionIconName,
} from "@niro/shared/config/suggestions"
import {
  BookOpenText,
  CalendarBlank,
  Code,
  FileText,
  MagnifyingGlass,
  Notepad,
  PaintBrush,
} from "@phosphor-icons/react/dist/ssr"

export {
  AUTH_DAILY_MESSAGE_LIMIT,
  AUTH_DAILY_MESSAGE_LIMIT_PRO,
  DAILY_FILE_UPLOAD_LIMIT,
  DAILY_FILE_UPLOAD_LIMIT_PRO,
  DAILY_LIMIT_PRO_MODELS,
  DAILY_IMAGE_GENERATION_LIMIT,
  DAILY_IMAGE_GENERATION_LIMIT_PRO,
  DAILY_VOICE_INPUT_LIMIT,
  DAILY_VOICE_INPUT_LIMIT_PRO,
  MAX_VOICE_RECORDING_BYTES,
  PREMIUM_PRICE,
  PREMIUM_ORIGINAL_PRICE,
  APP_NAME,
  APP_DOMAIN,
  SUPPORT_EMAIL,
  TERMS_URL,
  PRIVACY_URL,
  MESSAGE_MAX_LENGTH,
} from "@niro/shared/config/limits"

export {
  FREE_MODELS_IDS,
  MODEL_DEFAULT,
  DEFAULT_FAVORITE_MODELS,
} from "@niro/shared/models/config"

const ICON_MAP: Record<SuggestionIconName, typeof Notepad> = {
  notepad: Notepad,
  "magnifying-glass": MagnifyingGlass,
  "file-text": FileText,
  code: Code,
  "paint-brush": PaintBrush,
  "book-open-text": BookOpenText,
  calendar: CalendarBlank,
}

export const SUGGESTIONS = SHARED_SUGGESTIONS.map((category) => ({
  ...category,
  icon: ICON_MAP[category.icon],
}))

export const NEW_CHAT_TITLE = "New Chat"
