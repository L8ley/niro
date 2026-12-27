"use client"

import {
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu"
import { useBreakpoint } from "@/lib/hooks/use-breakpoint"
import { cn } from "@/lib/utils"
import {
  DotsThreeIcon,
  PencilSimpleIcon,
  TrashIcon,
} from "@phosphor-icons/react"
import { Menu, MenuTrigger } from "@ui-sdk/react/menu"
import { useRef, useState, type ReactElement, type ReactNode } from "react"
import { flushSync } from "react-dom"
import type { CloseEditor } from "./name-editor"
import { sidebarRowStyle } from "./row-style"

const LAYOUTS = {
  row: {
    item: cn(
      sidebarRowStyle,
      "has-[[data-slot=menu-trigger][data-open]]:bg-accent"
    ),
    actions: "top-1 right-1",
  },
  card: {
    item: "hover:bg-accent/50 has-[[data-slot=menu-trigger][data-open]]:bg-accent/50 rounded-lg border transition-colors",
    actions: "top-3 right-3",
  },
}

type ItemWithActionsProps = {
  name: string
  layout: keyof typeof LAYOUTS
  isCurrent?: boolean
  children: ReactNode
  renderEditor: (onClose: CloseEditor) => ReactElement
  renderDeleteDialog: (dialog: {
    isOpen: boolean
    setIsOpen: (isOpen: boolean) => void
  }) => ReactNode
}

export function ItemWithActions({
  name,
  layout,
  isCurrent = false,
  children,
  renderEditor,
  renderDeleteDialog,
}: ItemWithActionsProps): ReactElement {
  const [isRenaming, setIsRenaming] = useState(false)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const actionsRef = useRef<HTMLButtonElement>(null)
  const isMobile = useBreakpoint(768)

  const closeEditor: CloseEditor = ({ returnFocus }) => {
    // The actions button is back on the page only after this render.
    flushSync(() => setIsRenaming(false))
    if (returnFocus) actionsRef.current?.focus()
  }

  if (isRenaming) return renderEditor(closeEditor)

  return (
    <>
      <div
        role="group"
        className={cn(
          "group/item relative",
          LAYOUTS[layout].item,
          isCurrent && "bg-accent hover:bg-accent"
        )}
      >
        {children}
        <Menu modal={isMobile}>
          <MenuTrigger
            ref={actionsRef}
            aria-label={`Actions for ${name}`}
            className={cn(
              "icon-press text-primary hover:bg-secondary absolute flex size-7 items-center justify-center rounded-md transition duration-150",
              "md:opacity-0 md:group-hover/item:opacity-100 md:group-has-focus-visible/item:opacity-100 md:data-open:opacity-100 [@media(hover:none)]:opacity-100",
              LAYOUTS[layout].actions
            )}
          >
            <DotsThreeIcon aria-hidden weight="bold" className="size-4.5" />
          </MenuTrigger>
          <DropdownMenuContent align="end" className="w-40">
            <DropdownMenuItem
              className="gap-4"
              onSelect={() => setIsRenaming(true)}
            >
              <PencilSimpleIcon aria-hidden />
              Rename
            </DropdownMenuItem>
            <DropdownMenuItem
              destructive
              className="gap-4"
              onSelect={() => setIsDeleteOpen(true)}
            >
              <TrashIcon aria-hidden className="text-destructive" />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </Menu>
      </div>
      {renderDeleteDialog({
        isOpen: isDeleteOpen,
        setIsOpen: setIsDeleteOpen,
      })}
    </>
  )
}
