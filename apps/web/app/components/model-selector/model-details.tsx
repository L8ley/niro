import { addUTM } from "@/app/components/chat/utils"
import type { ModelConfig } from "@niro/shared/models/types"
import {
  ArrowSquareOutIcon,
  BrainIcon,
  ImageIcon,
  WrenchIcon,
} from "@phosphor-icons/react"
import { MakerIcon } from "./maker-icon"

const ABILITIES = [
  { key: "vision", label: "Vision", icon: ImageIcon },
  { key: "tools", label: "Tools", icon: WrenchIcon },
  { key: "reasoning", label: "Reasoning", icon: BrainIcon },
] as const

export function getAbilities(model: ModelConfig): (typeof ABILITIES)[number][] {
  return ABILITIES.filter(({ key }) => model[key])
}

const tokenFormat = new Intl.NumberFormat("en-US")
const priceFormat = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
})

function formatPrice(dollars: number | undefined): string | undefined {
  return dollars === undefined ? undefined : priceFormat.format(dollars)
}

export function ModelDetails({
  model,
}: {
  model: ModelConfig
}): React.JSX.Element {
  const abilities = getAbilities(model)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <MakerIcon makerId={model.baseProviderId} />
        <h3 className="min-w-0 text-sm font-medium wrap-anywhere">
          {model.name}
        </h3>
      </div>
      {model.description && (
        <p className="text-muted-foreground text-sm leading-relaxed wrap-anywhere">
          {model.description}
        </p>
      )}
      {abilities.length > 0 && (
        <ul className="text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 text-xs">
          {abilities.map(({ key, label, icon: Icon }) => (
            <li key={key} className="flex items-center gap-1">
              <Icon className="size-3.5" aria-hidden />
              {label}
            </li>
          ))}
        </ul>
      )}
      <dl className="flex flex-col gap-2 border-t pt-3 text-xs">
        <Fact
          term="Context"
          value={
            model.contextWindow === undefined
              ? undefined
              : `${tokenFormat.format(model.contextWindow)} tokens`
          }
        />
        <Fact term="Input / 1M tokens" value={formatPrice(model.inputCost)} />
        <Fact term="Output / 1M tokens" value={formatPrice(model.outputCost)} />
      </dl>
      {(model.apiDocs || model.modelPage) && (
        <div className="text-muted-foreground flex gap-4 border-t pt-3 text-xs">
          {model.apiDocs && (
            <DetailsLink url={model.apiDocs}>API docs</DetailsLink>
          )}
          {model.modelPage && (
            <DetailsLink url={model.modelPage}>Model page</DetailsLink>
          )}
        </div>
      )}
    </div>
  )
}

function Fact({ term, value }: { term: string; value?: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted-foreground">{term}</dt>
      <dd className="tabular-nums">{value ?? "Not listed"}</dd>
    </div>
  )
}

function DetailsLink({ url, children }: { url: string; children: string }) {
  return (
    <a
      href={addUTM(url)}
      target="_blank"
      rel="noopener noreferrer"
      className="hover:text-foreground flex items-center gap-1"
    >
      {children}
      <ArrowSquareOutIcon className="size-3" aria-hidden />
    </a>
  )
}
