"use client"

import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { useUserPreferences } from "@/lib/user-preference-store/provider"
import { useUser } from "@/lib/user-store/provider"
import { useState } from "react"
import { DialogManageMemories } from "./dialog-manage-memories"

export function MemorySettings(): React.JSX.Element | null {
  const { features } = useUser()
  const { preferences, setMemoryEnabled } = useUserPreferences()
  const [manageOpen, setManageOpen] = useState(false)

  if (!features.hasMemory) return null

  return (
    <div>
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-medium">Memory</h3>
          <p className="text-muted-foreground text-xs">
            Remember preferences and context across conversations
          </p>
        </div>
        <div className="flex items-center gap-2">
          {preferences.memoryEnabled && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setManageOpen(true)}
            >
              Manage
            </Button>
          )}
          <Switch
            aria-label="Memory"
            checked={preferences.memoryEnabled}
            onCheckedChange={setMemoryEnabled}
          />
        </div>
      </div>

      <DialogManageMemories isOpen={manageOpen} setIsOpen={setManageOpen} />
    </div>
  )
}
