"use client"

import { CONNECTOR_ICONS } from "@/components/icons/connectors"
import { Button, buttonVariants } from "@/components/ui/button"
import { PopoverContent } from "@/components/ui/popover"
import { Switch } from "@/components/ui/switch"
import { TooltipContent } from "@/components/ui/tooltip"
import {
  connectionsQueryOptions,
  getDisabledConnectors,
  initiateConnection,
  setDisabledConnectors,
} from "@/lib/connectors/client"
import { CONNECTORS } from "@/lib/connectors/definitions"
import {
  getImageGenEnabled,
  setImageGenEnabled,
} from "@/lib/tools/image-generation-client"
import { useUser } from "@/lib/user-store/provider"
import { cn } from "@/lib/utils"
import {
  ArrowUpRightIcon,
  CircleNotch,
  GlobeIcon,
  ImageIcon,
  SlidersHorizontal,
} from "@phosphor-icons/react"
import { useQuery } from "@tanstack/react-query"
import {
  Popover,
  PopoverClose,
  PopoverTitle,
  PopoverTrigger,
} from "@ui-sdk/react/popover"
import { toast } from "@ui-sdk/react/toast"
import { Tooltip, TooltipTrigger } from "@ui-sdk/react/tooltip"
import Link from "next/link"
import { useEffect, useId, useState } from "react"
import { PopoverContentAuth } from "./popover-content-auth"
import { RoundButton } from "./round-button"

type ButtonToolsProps = {
  enableSearch: boolean
  setEnableSearch: (enabled: boolean) => void
  isAuthenticated: boolean
}

const toolRowClassName =
  "flex min-h-11 items-center justify-between gap-3 rounded-lg px-2.5 py-1.5"
const toolSwitchRowClassName =
  "hover:bg-accent/70 focus-within:bg-accent/70 cursor-pointer transition-colors duration-(--motion-quick) motion-reduce:transition-none"

export function ButtonTools({
  enableSearch,
  setEnableSearch,
  isAuthenticated,
}: ButtonToolsProps): React.JSX.Element | null {
  const { user, features } = useUser()
  const id = useId()
  const [disabled, setDisabled] = useState<string[]>([])
  const [connecting, setConnecting] = useState<string | null>(null)
  const [imageGen, setImageGen] = useState(true)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    setDisabled(getDisabledConnectors())
    setImageGen(getImageGenEnabled())
  }, [])

  const {
    data: connections,
    isPending,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    ...connectionsQueryOptions(user?.id),
    enabled:
      isAuthenticated &&
      Boolean(user?.id) &&
      features.connectors.length > 0 &&
      open,
  })

  const hasTools =
    features.hasWebSearch ||
    features.hasImageGeneration ||
    features.connectors.length > 0
  if (!hasTools) return null

  const canSearch = isAuthenticated && features.hasWebSearch
  const searchState = enableSearch ? "Web search on" : "Web search off"
  const trigger = (
    <Tooltip>
      <TooltipTrigger
        render={
          <PopoverTrigger
            render={
              <RoundButton
                aria-label="Tools"
                aria-description={canSearch ? searchState : undefined}
                className="data-open:bg-accent dark:data-open:bg-accent relative"
              >
                <SlidersHorizontal aria-hidden />
                {canSearch && (
                  <GlobeIcon
                    aria-hidden
                    weight="bold"
                    className={cn(
                      "bg-popover ring-popover absolute -top-0.5 -right-0.5 size-3.5 rounded-full ring-2 motion-safe:transition-[scale,opacity] motion-safe:duration-(--motion-quick) motion-safe:ease-out",
                      !enableSearch && "scale-75 opacity-0"
                    )}
                  />
                )}
              </RoundButton>
            }
          />
        }
      />
      <TooltipContent>Tools</TooltipContent>
    </Tooltip>
  )

  if (!isAuthenticated) {
    return (
      <Popover open={open} onOpenChange={setOpen}>
        {trigger}
        <PopoverContentAuth />
      </Popover>
    )
  }

  const toggleConnector = (toolkit: string, enabled: boolean) => {
    const next = enabled
      ? disabled.filter((t) => t !== toolkit)
      : [...disabled, toolkit]
    setDisabled(next)
    setDisabledConnectors(next)
  }

  const handleConnect = async (toolkit: string) => {
    setConnecting(toolkit)
    try {
      window.location.href = await initiateConnection(toolkit)
    } catch {
      toast.error("Failed to initiate connection")
      setConnecting(null)
    }
  }

  const tools = [
    {
      id: "search",
      isAvailable: features.hasWebSearch,
      name: "Web search",
      description: "Look up current information",
      icon: GlobeIcon,
      checked: enableSearch,
      onCheckedChange: setEnableSearch,
    },
    {
      id: "image",
      isAvailable: features.hasImageGeneration,
      name: "Image generation",
      description: "Create and edit images",
      icon: ImageIcon,
      checked: imageGen,
      onCheckedChange: (checked: boolean) => {
        setImageGenEnabled(checked)
        setImageGen(checked)
      },
    },
  ].filter(({ isAvailable }) => isAvailable)

  return (
    <Popover open={open} onOpenChange={setOpen} presentation="auto">
      {trigger}
      <PopoverContent
        side="top"
        align="start"
        sideOffset={8}
        initialFocus='[role="switch"]'
        className="flex max-h-(--available-height) w-80 max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-xl p-0 shadow-lg data-[presentation=sheet]:max-h-[80dvh] data-[presentation=sheet]:w-full data-[presentation=sheet]:max-w-none data-[presentation=sheet]:rounded-t-2xl data-[presentation=sheet]:rounded-b-none data-[presentation=sheet]:pb-[env(safe-area-inset-bottom)]"
      >
        <div className="flex shrink-0 items-center justify-between border-b py-1.5 pr-2 pl-4">
          <PopoverTitle className="text-base font-medium">Tools</PopoverTitle>
          <PopoverClose
            className={buttonVariants({
              variant: "ghost",
              size: "sm",
              className: "text-muted-foreground h-10 rounded-lg text-xs sm:h-8",
            })}
          >
            Close
          </PopoverClose>
        </div>
        <div className="[&_[data-slot=switch][data-unchecked]]:border-muted-foreground min-h-0 overflow-y-auto overscroll-contain p-1.5">
          {tools.map((tool) => {
            const descriptionId = `${id}-${tool.id}`
            return (
              <label
                key={tool.id}
                className={cn(toolRowClassName, toolSwitchRowClassName)}
              >
                <span className="flex items-center gap-3">
                  <span
                    className={cn(
                      "bg-muted flex size-8 shrink-0 items-center justify-center rounded-lg motion-safe:transition-colors",
                      tool.checked ? "text-foreground" : "text-muted-foreground"
                    )}
                  >
                    <tool.icon
                      aria-hidden
                      className={cn(
                        "size-5 motion-safe:transition-transform",
                        !tool.checked && "scale-90"
                      )}
                    />
                  </span>
                  <span>
                    <span className="block text-sm font-medium">
                      {tool.name}
                    </span>
                    <span
                      id={descriptionId}
                      className="text-muted-foreground block text-xs"
                    >
                      {tool.description}
                    </span>
                  </span>
                </span>
                <Switch
                  aria-label={tool.name}
                  aria-describedby={descriptionId}
                  checked={tool.checked}
                  onCheckedChange={tool.onCheckedChange}
                />
              </label>
            )
          })}

          {features.connectors.length > 0 && (
            <section
              aria-labelledby={`${id}-connections`}
              className="not-first:mt-1.5 not-first:border-t not-first:pt-1.5"
            >
              <div className="flex items-center justify-between px-2.5">
                <h3
                  id={`${id}-connections`}
                  className="text-muted-foreground text-xs font-medium"
                >
                  Connections
                </h3>
                <Link
                  aria-label="Manage connections"
                  href="?settings=connections"
                  scroll={false}
                  onClick={() => setOpen(false)}
                  className={buttonVariants({
                    variant: "ghost",
                    size: "sm",
                    className:
                      "text-muted-foreground -mr-2 h-10 rounded-lg px-2 text-xs sm:h-8",
                  })}
                >
                  Manage
                  <ArrowUpRightIcon aria-hidden className="size-3" />
                </Link>
              </div>
              {isPending && (
                <p
                  role="status"
                  className="text-muted-foreground flex items-center gap-2 px-2.5 py-2 text-xs"
                >
                  <CircleNotch
                    aria-hidden
                    className="size-3.5 animate-spin motion-reduce:animate-none"
                  />
                  Checking connection status…
                </p>
              )}
              {isError && (
                <div className="bg-muted/50 mx-2.5 mb-1.5 rounded-lg px-2.5 py-2">
                  <p role="alert" className="text-sm">
                    {connections
                      ? "Couldn't refresh your connections. Showing last known status."
                      : "Couldn't load your connections."}
                  </p>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="mt-1 text-xs"
                    disabled={isFetching}
                    onClick={() => void refetch()}
                  >
                    Try again
                  </Button>
                </div>
              )}
              <ul>
                {features.connectors.map((toolkit) => {
                  const { name } = CONNECTORS[toolkit]
                  const Icon = CONNECTOR_ICONS[toolkit]
                  const isConnected = connections?.some(
                    (connection) => connection.toolkit === toolkit
                  )
                  const isDisabled = disabled.includes(toolkit)
                  const isConnecting = connecting === toolkit
                  const Row = isConnected ? "label" : "div"

                  return (
                    <li key={toolkit}>
                      <Row
                        className={cn(
                          toolRowClassName,
                          isConnected && toolSwitchRowClassName
                        )}
                      >
                        <span className="flex items-center gap-3 text-sm">
                          <span className="flex size-8 shrink-0 items-center justify-center">
                            <Icon
                              aria-hidden
                              className={cn(
                                "size-4 motion-safe:transition-[scale,opacity]",
                                isConnected &&
                                  isDisabled &&
                                  "scale-90 opacity-55"
                              )}
                            />
                          </span>
                          {name}
                        </span>
                        {isConnected ? (
                          <Switch
                            aria-label={name}
                            checked={!isDisabled}
                            onCheckedChange={(checked) =>
                              toggleConnector(toolkit, checked)
                            }
                          />
                        ) : connections ? (
                          <Button
                            variant="outline"
                            size="sm"
                            className="rounded-lg text-xs"
                            aria-label={`Connect ${name}`}
                            aria-busy={isConnecting}
                            disabled={connecting !== null}
                            onClick={() => void handleConnect(toolkit)}
                          >
                            {isConnecting ? "Connecting…" : "Connect"}
                          </Button>
                        ) : null}
                      </Row>
                    </li>
                  )
                })}
              </ul>
            </section>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
