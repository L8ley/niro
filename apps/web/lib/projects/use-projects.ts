import { createClient } from "@/lib/supabase/client"
import { useUser } from "@/lib/user-store/provider"
import { useQuery } from "@tanstack/react-query"

export function useProjects() {
  const { user } = useUser()
  return useQuery({
    queryKey: ["projects", user?.id],
    enabled: !!user,
    queryFn: async () => {
      if (!user) throw new Error("Unauthorized")
      const { data, error } = await createClient()
        .from("projects")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: true })

      if (error) throw error
      return data
    },
  })
}
