"use client"

import { buttonVariants } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { APP_NAME } from "@/lib/config"
import { useUserPreferences } from "@/lib/user-preference-store/provider"
import {
  CornersOutIcon,
  DesktopIcon,
  MoonIcon,
  SidebarSimpleIcon,
  SunIcon,
  type Icon,
} from "@phosphor-icons/react"
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control"
import { useTheme } from "next-themes"

function AppearanceChoice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: ReadonlyArray<{ value: T; label: string; icon: Icon }>
  onChange: (value: T) => void
}) {
  return (
    <div>
      <h3 className="mb-2 text-sm font-medium">{label}</h3>
      <SegmentedControl
        aria-label={label}
        value={value}
        onValueChange={(choice, details) => {
          if (choice === null) details.cancel()
          else onChange(choice)
        }}
        className="bg-muted flex gap-1 rounded-xl p-1"
      >
        {options.map(({ value, label, icon: ChoiceIcon }) => (
          <SegmentedControlItem
            key={value}
            value={value}
            className={buttonVariants({
              variant: "ghost",
              className:
                "text-muted-foreground data-checked:bg-background data-checked:text-foreground h-10 min-w-0 flex-1 rounded-lg px-2 data-checked:shadow-xs motion-reduce:transition-none",
            })}
          >
            <ChoiceIcon aria-hidden />
            {label}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
    </div>
  )
}

export function AppearanceSettings(): React.JSX.Element {
  const { theme, setTheme } = useTheme()
  const {
    preferences,
    setLayout,
    setPromptSuggestions,
    setShowToolInvocations,
  } = useUserPreferences()
  return (
    <>
      <AppearanceChoice
        label="Theme"
        value={theme ?? "system"}
        onChange={setTheme}
        options={[
          { value: "system", label: "System", icon: DesktopIcon },
          { value: "light", label: "Light", icon: SunIcon },
          { value: "dark", label: "Dark", icon: MoonIcon },
        ]}
      />
      <AppearanceChoice
        label="Layout"
        value={preferences.layout}
        onChange={setLayout}
        options={[
          { value: "sidebar", label: "Sidebar", icon: SidebarSimpleIcon },
          { value: "fullscreen", label: "Fullscreen", icon: CornersOutIcon },
        ]}
      />
      <div className="divide-y border-t">
        {[
          {
            label: "Prompt suggestions",
            description: "Get ideas for what to ask when you start a chat",
            checked: preferences.promptSuggestions,
            onChange: setPromptSuggestions,
          },
          {
            label: "Tool invocations",
            description: `See which tools ${APP_NAME} used in a chat and what they did`,
            checked: preferences.showToolInvocations,
            onChange: setShowToolInvocations,
          },
        ].map(({ label, description, checked, onChange }) => (
          <label
            key={label}
            className="flex cursor-pointer items-center justify-between gap-4 py-4"
          >
            <span>
              <span className="block text-sm font-medium">{label}</span>
              <span className="text-muted-foreground text-xs">
                {description}
              </span>
            </span>
            <Switch
              aria-label={label}
              checked={checked}
              onCheckedChange={onChange}
            />
          </label>
        ))}
      </div>
    </>
  )
}
