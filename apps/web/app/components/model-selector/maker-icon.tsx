import { PROVIDERS } from "@/lib/providers"

export function MakerIcon({
  makerId,
}: {
  makerId: string
}): React.JSX.Element | null {
  const maker = PROVIDERS.find(({ id }) => id === makerId)
  if (!maker) return null
  return <maker.icon className="size-5 shrink-0" aria-hidden />
}
