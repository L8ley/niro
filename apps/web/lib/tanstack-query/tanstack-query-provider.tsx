"use client"

import {
  isServer,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query"
import { useState, type ReactNode } from "react"

const FRESH_MS = 60 * 1000
const KEEP_UNUSED_MS = 30 * 60 * 1000

function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: FRESH_MS,
        // On the server a timer would hold each visitor's data after the request.
        gcTime: isServer ? Infinity : KEEP_UNUSED_MS,
        refetchOnWindowFocus: false,
      },
    },
  })
}

export function TanstackQueryProvider({
  children,
}: {
  children: ReactNode
}): React.JSX.Element {
  const [queryClient] = useState(createQueryClient)

  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
}
