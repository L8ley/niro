"use client"

import {
  openSettings,
  settingsHref,
} from "@/app/components/layout/settings/navigation"
import { formatDailyResetTime, type DailyLimitNotice } from "@/lib/daily-usage"
import { toast } from "@ui-sdk/react/toast"
import { useEffect, useState } from "react"

const VIEW_USAGE = "View usage"

function openUsageSettings(event?: Event): void {
  if (
    event instanceof MouseEvent &&
    (event.button !== 0 ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey)
  ) {
    return
  }

  event?.preventDefault()
  openSettings("usage")
}

export function showUsageLimitToast(notice: DailyLimitNotice): void {
  toast(notice.error, {
    type: "error",
    description: `Resets ${formatDailyResetTime(notice.resetAt)}`,
    action: {
      label: VIEW_USAGE,
      href: settingsHref("usage"),
      onAction: openUsageSettings,
    },
  })
}

export function UsageLimitNotice({ notice }: { notice: DailyLimitNotice }) {
  const [details, setDetails] = useState<{ href: string; resetText: string }>()

  useEffect(() => {
    setDetails({
      href: settingsHref("usage"),
      resetText: formatDailyResetTime(notice.resetAt),
    })
  }, [notice.resetAt])

  return (
    <div className="bg-muted/50 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg px-3 py-2.5 text-sm">
      <div className="space-y-0.5">
        <p>{notice.error}</p>
        {details && (
          <p className="text-muted-foreground text-xs">
            {Date.parse(notice.resetAt) <= Date.now() ? "Reset" : "Resets"}{" "}
            <time dateTime={notice.resetAt}>{details.resetText}</time>
          </p>
        )}
      </div>
      <a
        href={details?.href ?? "?settings=usage"}
        onClick={(event) => openUsageSettings(event.nativeEvent)}
        className="shrink-0 underline underline-offset-4"
      >
        {VIEW_USAGE}
      </a>
    </div>
  )
}
