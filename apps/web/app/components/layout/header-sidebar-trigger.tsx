import { Button } from "@/components/ui/button"
import { useSidebar } from "@/components/ui/sidebar"
import { TooltipContent } from "@/components/ui/tooltip"
import { SidebarSimpleIcon } from "@phosphor-icons/react"
import { Tooltip, TooltipTrigger } from "@ui-sdk/react/tooltip"

export function HeaderSidebarTrigger(): React.JSX.Element {
  const { isMobile, open, openMobile, toggleSidebar } = useSidebar()
  const isOpen = isMobile ? openMobile : open

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            aria-label="Toggle sidebar"
            onClick={toggleSidebar}
            className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring ring-offset-background pointer-events-auto transition-colors focus-visible:ring-2 focus-visible:ring-offset-2"
          >
            <SidebarSimpleIcon aria-hidden className="size-5" />
          </Button>
        }
      />
      <TooltipContent>
        {isOpen ? "Close sidebar" : "Open sidebar"}
      </TooltipContent>
    </Tooltip>
  )
}
