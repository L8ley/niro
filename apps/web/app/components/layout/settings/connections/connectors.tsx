"use client"

import { CONNECTOR_ICONS } from "@/components/icons/connectors"
import { Button } from "@/components/ui/button"
import { APP_NAME } from "@/lib/config"
import {
  connectionsQueryOptions,
  initiateConnection,
} from "@/lib/connectors/client"
import { CONNECTORS } from "@/lib/connectors/definitions"
import { useUser } from "@/lib/user-store/provider"
import { CircleNotch, Trash } from "@phosphor-icons/react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "@ui-sdk/react/toast"
import { useState } from "react"

async function deleteConnection(
  connectionId: string
): Promise<{ message?: string; error?: string }> {
  const response = await fetch(
    `/api/connectors?connectionId=${encodeURIComponent(connectionId)}`,
    { method: "DELETE" }
  )
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || "Failed to disconnect")
  return data
}

export function Connectors() {
  const { user, features } = useUser()
  const queryClient = useQueryClient()
  const [connecting, setConnecting] = useState<string | null>(null)
  const query = connectionsQueryOptions(user?.id)

  const {
    data: connections,
    isPending,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    ...query,
    enabled: !!user?.id,
  })

  const deleteMutation = useMutation({
    mutationKey: query.queryKey,
    mutationFn: deleteConnection,
    onSuccess: async (_, connectionId) => {
      // A read started before the delete can still contain the removed account.
      await queryClient.cancelQueries({ queryKey: query.queryKey })
      queryClient.setQueryData(query.queryKey, (previous) =>
        previous?.filter((connection) => connection.id !== connectionId)
      )
    },
    onError: (error) => {
      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to disconnect. Please try again."
      )
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: query.queryKey })
    },
  })

  const handleConnect = async (toolkit: string) => {
    if (!user?.id) {
      toast.error("Please sign in to connect data sources")
      return
    }

    setConnecting(toolkit)

    try {
      window.location.href = await initiateConnection(toolkit)
    } catch {
      toast.error("Failed to initiate connection")
      setConnecting(null)
    }
  }

  const handleDelete = (connectionId: string, connectorName: string) => {
    deleteMutation.mutate(connectionId, {
      onSuccess: (data) => {
        toast.success(
          data.message || `${connectorName} disconnected successfully`
        )
      },
    })
  }

  return (
    <div>
      <h3 className="mb-2 text-lg font-medium">Data Connections</h3>
      <p className="text-muted-foreground text-sm">
        Connect your accounts to let {APP_NAME} look up your emails, documents,
        and calendar events when you ask.
      </p>
      <p className="text-muted-foreground text-sm">
        Access is read-only and your data is only fetched when you request it in
        a conversation.
      </p>

      {isPending && (
        <p
          role="status"
          className="text-muted-foreground mt-4 flex items-center gap-2 text-sm"
        >
          <CircleNotch
            aria-hidden
            className="size-4 animate-spin motion-reduce:animate-none"
          />
          Checking connection status…
        </p>
      )}
      {isError && (
        <div className="mt-4 space-y-3 rounded-xl border p-4">
          <p role="alert" className="text-sm">
            {connections
              ? "Couldn't refresh your connections. Showing last known status."
              : "Couldn't load your connections."}
          </p>
          <Button
            variant="outline"
            size="sm"
            disabled={isFetching}
            onClick={() => void refetch()}
          >
            Try again
          </Button>
        </div>
      )}
      <div className="mt-4 grid grid-cols-1 gap-3">
        {features.connectors.map((toolkit) => {
          const { name, description } = CONNECTORS[toolkit]
          const Icon = CONNECTOR_ICONS[toolkit]
          const connection = connections?.find(
            (item) => item.toolkit === toolkit
          )
          const isConnecting = connecting === toolkit
          const isDisconnecting =
            deleteMutation.isPending &&
            deleteMutation.variables === connection?.id

          return (
            <div
              key={toolkit}
              className="flex items-center justify-between gap-2 rounded-xl border p-3"
            >
              <div className="flex items-center gap-3">
                <div className="bg-muted flex size-9 shrink-0 items-center justify-center rounded-lg">
                  <Icon className="size-5" />
                </div>
                <div>
                  <h4 className="text-sm font-medium">{name}</h4>
                  <p className="text-muted-foreground text-xs">{description}</p>
                  {connection && (
                    <p className="text-primary mt-1 text-xs font-medium">
                      Connected
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {connection ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Disconnect ${name}`}
                    onClick={() => handleDelete(connection.id, name)}
                    disabled={connecting !== null || deleteMutation.isPending}
                  >
                    <Trash className="size-4" />
                    {isDisconnecting ? "Disconnecting…" : "Disconnect"}
                  </Button>
                ) : connections ? (
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label={`Connect ${name}`}
                    onClick={() => handleConnect(toolkit)}
                    disabled={connecting !== null || deleteMutation.isPending}
                  >
                    {isConnecting ? (
                      <>
                        <CircleNotch className="size-4 animate-spin" />
                        Connecting…
                      </>
                    ) : (
                      "Connect"
                    )}
                  </Button>
                ) : null}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
