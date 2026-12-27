import { Button, buttonVariants } from "@/components/ui/button"
import {
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu"
import { TooltipContent } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import {
  ArrowClockwise,
  Copy,
  DotsThree,
  PencilSimple,
  Trash,
} from "@phosphor-icons/react"
import {
  Menu,
  MenuGroup,
  MenuGroupLabel,
  MenuTrigger,
} from "@ui-sdk/react/menu"
import { Tooltip, TooltipTrigger } from "@ui-sdk/react/tooltip"

function CopyFeedback({
  copied,
  children,
}: {
  copied: boolean
  children: React.ReactNode
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid place-items-center *:col-start-1 *:row-start-1",
        !copied &&
          "motion-safe:*:transition-[scale,opacity] motion-safe:*:duration-(--motion-quick) motion-safe:*:ease-out"
      )}
    >
      <span className={copied ? "scale-90 opacity-0" : undefined}>
        {children}
      </span>
      <svg
        className={copied ? undefined : "scale-90 opacity-0"}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path
          d="M4 12.5 9 17.5 20 6.5"
          pathLength="1"
          strokeDasharray="1"
          className={
            copied
              ? "motion-safe:animate-[draw-check_var(--motion-quick)_ease-out]"
              : undefined
          }
        />
      </svg>
    </span>
  )
}

type MessageControlsProps = {
  modelLabel?: React.ReactNode
  copied?: boolean
  onCopy?: () => void
  onEdit?: () => void
  onDelete?: () => void
  onReload?: () => void
}

export function MessageControls({
  modelLabel,
  copied = false,
  onCopy,
  onEdit,
  onDelete,
  onReload,
}: MessageControlsProps) {
  const actions = [
    {
      label: "Copy text",
      hint: copied ? "Copied!" : undefined,
      icon: Copy,
      run: onCopy,
    },
    { label: "Edit", icon: PencilSimple, run: onEdit },
    { label: "Regenerate", icon: ArrowClockwise, run: onReload },
    {
      label: "Delete",
      icon: Trash,
      run: onDelete,
      confirm: "Deletes this message",
    },
  ].filter((action) => action.run)

  return (
    <>
      {copied && (
        <span role="status" className="sr-only">
          Copied!
        </span>
      )}
      <Menu>
        <MenuTrigger
          aria-label="Message actions"
          className={buttonVariants({
            variant: "ghost",
            size: "icon",
            className:
              "text-muted-foreground size-10 rounded-full sm:[@media(hover:hover)]:hidden",
          })}
        >
          <CopyFeedback copied={copied}>
            <DotsThree weight="bold" />
          </CopyFeedback>
        </MenuTrigger>
        <DropdownMenuContent align={onEdit ? "end" : "start"}>
          <MenuGroup>
            {modelLabel && (
              <MenuGroupLabel className="block max-w-56 truncate px-2 py-1.5">
                {modelLabel}
              </MenuGroupLabel>
            )}
            {actions.map(({ label, icon: Icon, run, confirm }) => (
              <DropdownMenuItem
                key={label}
                className="min-h-11"
                onSelect={run}
                data-destructive={confirm ? "" : undefined}
                data-agent-confirm={confirm}
              >
                <Icon aria-hidden />
                {label}
              </DropdownMenuItem>
            ))}
          </MenuGroup>
        </DropdownMenuContent>
      </Menu>
      <div className="hidden items-center opacity-0 transition-opacity group-focus-within/message:opacity-100 group-hover/message:opacity-100 sm:[@media(hover:hover)]:flex">
        {actions.map(({ label, hint = label, icon: Icon, run, confirm }) => (
          <Tooltip key={label} closeOnPress={run !== onCopy}>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-muted-foreground size-8 rounded-full"
                  aria-label={label}
                  onClick={run}
                  data-destructive={confirm ? "" : undefined}
                  data-agent-confirm={confirm}
                >
                  {run === onCopy ? (
                    <CopyFeedback copied={copied}>
                      <Icon />
                    </CopyFeedback>
                  ) : (
                    <Icon aria-hidden />
                  )}
                </Button>
              }
            />
            <TooltipContent side="bottom">{hint}</TooltipContent>
          </Tooltip>
        ))}
        {modelLabel && (
          <span className="text-muted-foreground ml-2 text-xs">
            {modelLabel}
          </span>
        )}
      </div>
    </>
  )
}
