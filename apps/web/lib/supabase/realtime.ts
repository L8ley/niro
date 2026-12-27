import type { Database } from "@niro/shared/database.types"
import type { RealtimeChannel } from "@supabase/supabase-js"
import { createClient } from "./client"

type RowUpdateSource = {
  table: keyof Database["public"]["Tables"]
  filter: string
}

export function subscribeToRowUpdates<Row extends Record<string, unknown>>(
  { table, filter }: RowUpdateSource,
  onUpdate: (row: Row) => void
): () => void {
  const supabase = createClient()
  let channel: RealtimeChannel | undefined
  let isStopped = false

  // The client builds its join message before it loads the session. Without
  // this it listens as a signed-out visitor and never sees private rows.
  void supabase.realtime.setAuth().then(() => {
    if (isStopped) return
    channel = supabase
      .channel(`public:${table}:${filter}`)
      .on<Row>(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table, filter },
        ({ new: row }) => onUpdate(row)
      )
      .subscribe()
  })

  return () => {
    isStopped = true
    if (channel) void supabase.removeChannel(channel)
  }
}
