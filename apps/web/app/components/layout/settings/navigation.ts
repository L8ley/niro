import type { SettingsTab } from "./settings-dialog"

export function settingsHref(tab: SettingsTab, requestedModel?: string) {
  const url = new URL(window.location.href)
  url.searchParams.set("settings", tab)
  if (requestedModel) url.searchParams.set("requestedModel", requestedModel)
  return `${url.pathname}${url.search}${url.hash}`
}

export function openSettings(tab: SettingsTab, requestedModel?: string) {
  window.history.replaceState(null, "", settingsHref(tab, requestedModel))
}
