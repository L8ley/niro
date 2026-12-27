"use client"

import { Button } from "@/components/ui/button"
import { APP_NAME, DAILY_LIMIT_PRO_MODELS } from "@/lib/config"
import { formatDailyResetTime } from "@/lib/daily-usage"
import { useModelCatalog } from "@/lib/model-store/provider"
import { useUser } from "@/lib/user-store/provider"
import { useQuery } from "@tanstack/react-query"
import {
  Meter,
  MeterIndicator,
  MeterLabel,
  MeterTrack,
  MeterValue,
} from "@ui-sdk/react/meter"
import { z } from "zod"

const usageCount = z.number().int().nonnegative()
const usageLimit = z.number().int().positive()
const dailyUsageSchema = z.object({
  dailyCount: usageCount,
  dailyProCount: usageCount,
  dailyImageCount: usageCount,
  dailyLimit: usageLimit,
  imageLimit: usageLimit,
  dailyFileUploadCount: usageCount,
  fileUploadLimit: usageLimit,
  dailyVoiceCount: usageCount,
  voiceLimit: usageLimit,
  resetAt: z.iso.datetime(),
})

async function fetchDailyUsage({ signal }: { signal: AbortSignal }) {
  const response = await fetch("/api/rate-limits", { signal })
  if (!response.ok) throw new Error("Couldn't load daily usage")
  return dailyUsageSchema.parse(await response.json())
}

function UsageMeter({
  label,
  count,
  limit,
}: {
  label: string
  count: number
  limit: number
}) {
  return (
    <Meter
      value={count}
      max={limit}
      getValueLabel={() => `${count} of ${limit} used`}
      className="space-y-1.5"
    >
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <MeterLabel>{label}</MeterLabel>
        <MeterValue className="text-muted-foreground text-xs tabular-nums">
          {count} of {limit} used
        </MeterValue>
      </div>
      <MeterTrack className="bg-muted h-1.5 overflow-hidden rounded-full">
        <MeterIndicator className="bg-foreground/65 h-full rounded-full" />
      </MeterTrack>
    </Meter>
  )
}

export function UsageSection(): React.JSX.Element | null {
  const { user, features } = useUser()
  const { userKeyStatus } = useModelCatalog()
  const isPremium = user?.premium === true
  const usage = useQuery({
    queryKey: ["usage", user?.id, isPremium],
    queryFn: fetchDailyUsage,
    enabled: !!user?.id,
    refetchOnMount: "always",
    retry: false,
  })

  if (!user) return null

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="text-sm font-medium">Daily usage</h3>
        {usage.data && (
          <span className="text-muted-foreground text-xs">
            Resets{" "}
            <time dateTime={usage.data.resetAt}>
              {formatDailyResetTime(usage.data.resetAt)}
            </time>
          </span>
        )}
      </div>
      {usage.isPending ? (
        <p role="status" className="text-muted-foreground text-sm">
          Loading daily usage…
        </p>
      ) : usage.isError ? (
        <div className="flex items-center justify-between gap-3">
          <p role="alert" className="text-muted-foreground text-sm">
            Daily usage is unavailable.
          </p>
          <Button variant="outline" size="sm" onClick={() => usage.refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <>
          <UsageMeter
            label="Free-model messages"
            count={usage.data.dailyCount}
            limit={usage.data.dailyLimit}
          />
          {(isPremium ||
            userKeyStatus.openrouter ||
            usage.data.dailyProCount > 0) && (
            <UsageMeter
              label="Premium-model messages"
              count={usage.data.dailyProCount}
              limit={DAILY_LIMIT_PRO_MODELS}
            />
          )}
          {features.hasImageGeneration && (
            <UsageMeter
              label="Image generations"
              count={usage.data.dailyImageCount}
              limit={usage.data.imageLimit}
            />
          )}
          <UsageMeter
            label="File uploads"
            count={usage.data.dailyFileUploadCount}
            limit={usage.data.fileUploadLimit}
          />
          <UsageMeter
            label="Voice recordings"
            count={usage.data.dailyVoiceCount}
            limit={usage.data.voiceLimit}
          />
          {userKeyStatus.openrouter && (
            <p className="text-muted-foreground text-xs">
              Requests made with your OpenRouter key still count toward{" "}
              {APP_NAME}’s message limits.
            </p>
          )}
        </>
      )}
    </section>
  )
}
