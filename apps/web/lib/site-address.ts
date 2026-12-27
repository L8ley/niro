const FAVICON_SERVICE = "https://www.google.com/s2/favicons"

export function isWebAddress(address: string): boolean {
  return /^https?:\/\//i.test(address) && URL.canParse(address)
}

export function getSiteName(address: string): string {
  if (!isWebAddress(address)) return address
  return new URL(address).hostname.replace(/^www\./, "")
}

// The icon service learns which site was mentioned, never which page.
export function getFavicon(address: string | null): string | null {
  if (!address || !isWebAddress(address)) return null
  const query = new URLSearchParams({ domain: getSiteName(address), sz: "32" })
  return `${FAVICON_SERVICE}?${query}`
}

export function formatUrl(address: string): string {
  return address.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "")
}
