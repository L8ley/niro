import { MotionConfigProvider } from "@/components/motion-config-provider"
import { SidebarProvider } from "@/components/ui/sidebar"
import { Toaster } from "@/components/ui/toast"
import { getBillingConfig } from "@/lib/billing/config"
import { ActiveChatProvider } from "@/lib/chat-store/active-chat/provider"
import { ChatsProvider } from "@/lib/chat-store/chats/provider"
import { getFeatures } from "@/lib/features"
import { ModelProvider } from "@/lib/model-store/provider"
import { TanstackQueryProvider } from "@/lib/tanstack-query/tanstack-query-provider"
import { UserPreferencesProvider } from "@/lib/user-preference-store/provider"
import { UserProvider } from "@/lib/user-store/provider"
import { getUserProfile } from "@/lib/user/api"

export default async function AppLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const userProfile = await getUserProfile()
  const billing = getBillingConfig()

  return (
    <MotionConfigProvider>
      <TanstackQueryProvider>
        <UserProvider
          initialUser={userProfile}
          features={getFeatures()}
          isBillingEnabled={billing !== null}
          isTaxAddedAtCheckout={billing?.usesManagedPayments ?? false}
        >
          <ModelProvider>
            <ChatsProvider userId={userProfile?.id}>
              <ActiveChatProvider>
                <UserPreferencesProvider
                  userId={userProfile?.id}
                  initialPreferences={userProfile?.preferences}
                >
                  <SidebarProvider defaultOpen>
                    <Toaster />
                    {children}
                  </SidebarProvider>
                </UserPreferencesProvider>
              </ActiveChatProvider>
            </ChatsProvider>
          </ModelProvider>
        </UserProvider>
      </TanstackQueryProvider>
    </MotionConfigProvider>
  )
}
