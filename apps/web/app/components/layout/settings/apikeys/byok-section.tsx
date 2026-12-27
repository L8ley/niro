"use client"

import {
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { APP_NAME } from "@/lib/config"
import { fetchClient } from "@/lib/fetch"
import { useModelCatalog } from "@/lib/model-store/provider"
import { toast } from "@/lib/toast"
import { OpenRouter } from "@lobehub/icons"
import { CircleNotch, Trash } from "@phosphor-icons/react"
import { useMutation } from "@tanstack/react-query"
import { AlertDialog, AlertDialogTrigger } from "@ui-sdk/react/alert-dialog"
import { useState } from "react"

const FIELD_ID = "openrouter-api-key"

type KeyChange = { method: "POST"; apiKey: string } | { method: "DELETE" }

async function changeSavedKey({ method, ...key }: KeyChange) {
  const response = await fetchClient("/api/user-keys", {
    method,
    body: JSON.stringify({ provider: "openrouter", ...key }),
  })
  if (!response.ok) throw new Error(`Key request failed: ${response.status}`)
}

export function ByokSection(): React.JSX.Element {
  const { userKeyStatus, refreshAll } = useModelCatalog()
  const hasSavedKey = userKeyStatus.openrouter
  const [typedKey, setTypedKey] = useState("")
  const apiKey = typedKey.trim()

  const refreshAccess = async () => {
    await refreshAll()
    setTypedKey("")
  }

  const saveKey = useMutation({
    mutationFn: () => changeSavedKey({ method: "POST", apiKey }),
    onSuccess: () => {
      toast({
        title: "API key saved",
        description: "OpenRouter will check the key when you use it.",
      })
      return refreshAccess()
    },
    onError: () => toast({ title: "Failed to save API key", status: "error" }),
  })
  const deleteKey = useMutation({
    mutationFn: () => changeSavedKey({ method: "DELETE" }),
    onSuccess: () => {
      toast({ title: "API key deleted" })
      return refreshAccess()
    },
    onError: () =>
      toast({ title: "Failed to delete API key", status: "error" }),
  })
  const isBusy = saveKey.isPending || deleteKey.isPending

  return (
    <section>
      <h3 className="mb-2 flex items-center gap-2 text-lg font-medium">
        <OpenRouter aria-hidden size={20} />
        OpenRouter API Key
      </h3>
      <p className="text-muted-foreground text-sm">
        {APP_NAME} encrypts your saved key. OpenRouter may charge you for
        requests. {APP_NAME} daily limits still apply.
      </p>
      <AlertDialog>
        <form
          className="mt-6 rounded-lg border p-6"
          onSubmit={(event) => {
            event.preventDefault()
            saveKey.mutate()
          }}
        >
          <Label htmlFor={FIELD_ID} className="sr-only">
            API Key
          </Label>
          <Input
            id={FIELD_ID}
            type="password"
            autoComplete="off"
            placeholder={hasSavedKey ? "Replace saved key" : "sk-or-v1-…"}
            value={typedKey}
            onValueChange={setTypedKey}
            disabled={saveKey.isPending}
          />
          <div className="mt-2 flex items-center justify-between gap-2">
            <a
              href="https://openrouter.ai/settings/keys"
              target="_blank"
              rel="noopener noreferrer"
              className="text-muted-foreground text-xs hover:underline"
            >
              Get API key →
            </a>
            <div className="flex gap-2">
              {hasSavedKey && (
                <AlertDialogTrigger
                  render={
                    <Button variant="outline" size="sm" disabled={isBusy}>
                      <Trash aria-hidden />
                      Delete
                    </Button>
                  }
                />
              )}
              <Button
                type="submit"
                size="sm"
                aria-label="Save"
                aria-busy={saveKey.isPending}
                disabled={!apiKey || isBusy}
              >
                {saveKey.isPending ? (
                  <CircleNotch
                    aria-hidden
                    className="size-4 animate-spin motion-reduce:animate-none"
                  />
                ) : (
                  "Save"
                )}
              </Button>
            </div>
          </div>
        </form>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete API Key</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the key from {APP_NAME}. It stays active on
              OpenRouter.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteKey.mutate()}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}
