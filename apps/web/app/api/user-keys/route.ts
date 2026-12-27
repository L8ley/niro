import { authenticateRequest } from "@/lib/auth/authenticate-request"
import { encryptKey } from "@/lib/encryption"
import { z } from "zod"

const deleteKeySchema = z.object({ provider: z.literal("openrouter") })
const saveKeySchema = deleteKeySchema.extend({ apiKey: z.string().min(1) })

export async function POST(request: Request): Promise<Response> {
  try {
    const { userId, supabase } = await authenticateRequest()
    if (!userId || !supabase) {
      return Response.json({ error: "Unauthorized" }, { status: 401 })
    }

    const parsed = saveKeySchema.safeParse(
      await request.json().catch(() => undefined)
    )
    if (!parsed.success) {
      return Response.json(
        { error: "Invalid provider or API key" },
        { status: 400 }
      )
    }
    const { provider, apiKey } = parsed.data

    const { data: previousKey, error: lookupError } = await supabase
      .from("user_keys")
      .select("provider")
      .eq("user_id", userId)
      .eq("provider", provider)
      .maybeSingle()
    if (lookupError) {
      console.error("Couldn't check for an earlier API key:", lookupError)
    }

    const { encrypted, iv } = encryptKey(apiKey)
    const { error: saveError } = await supabase.from("user_keys").upsert({
      user_id: userId,
      provider,
      encrypted_key: encrypted,
      iv,
      updated_at: new Date().toISOString(),
    })
    if (saveError) {
      // The error's details can quote the whole row, encrypted key included.
      console.error("Couldn't save an API key:", {
        code: saveError.code,
        message: saveError.message,
      })
      return Response.json({ error: "Failed to save API key" }, { status: 500 })
    }

    const isNewKey = !previousKey
    return Response.json({
      success: true,
      isNewKey,
      message: isNewKey ? "API key saved" : "API key updated",
    })
  } catch (error) {
    console.error("Unexpected error while saving an API key:", error)
    return Response.json({ error: "Internal server error" }, { status: 500 })
  }
}

export async function DELETE(request: Request): Promise<Response> {
  try {
    const { userId, supabase } = await authenticateRequest()
    if (!userId || !supabase) {
      return Response.json({ error: "Unauthorized" }, { status: 401 })
    }

    const parsed = deleteKeySchema.safeParse(
      await request.json().catch(() => undefined)
    )
    if (!parsed.success) {
      return Response.json({ error: "Invalid provider" }, { status: 400 })
    }

    const { error } = await supabase
      .from("user_keys")
      .delete()
      .eq("user_id", userId)
      .eq("provider", parsed.data.provider)
    if (error) {
      console.error("Couldn't delete an API key:", error)
      return Response.json(
        { error: "Failed to delete API key" },
        { status: 500 }
      )
    }

    return Response.json({ success: true })
  } catch (error) {
    console.error("Unexpected error while deleting an API key:", error)
    return Response.json({ error: "Internal server error" }, { status: 500 })
  }
}
