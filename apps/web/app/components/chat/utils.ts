import { APP_DOMAIN } from "@/lib/config"
import { isWebAddress } from "@/lib/site-address"

export function addUTM(address: string): string {
  if (!isWebAddress(address)) return address
  const url = new URL(address)
  url.searchParams.set("utm_source", new URL(APP_DOMAIN).hostname)
  url.searchParams.set("utm_medium", "research")
  return url.toString()
}
