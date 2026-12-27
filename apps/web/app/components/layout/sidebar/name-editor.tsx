"use client"

import { useClickOutside } from "@/lib/hooks/use-click-outside"
import { cn } from "@/lib/utils"
import { CheckIcon, XIcon } from "@phosphor-icons/react"
import { Button as ButtonPrimitive } from "@ui-sdk/react/button"
import { Input as InputPrimitive } from "@ui-sdk/react/input"
import { useEffect, useRef, useState, type ReactNode } from "react"

const LAYOUTS = {
  row: {
    editor: "bg-accent h-9 rounded-md py-1 pr-1 pl-2 text-sm",
    actions: "gap-0.5",
    button: "size-7 [&_svg]:size-4",
  },
  card: {
    editor: "bg-accent/50 rounded-lg border p-3 font-medium",
    actions: "gap-1",
    button: "size-6 [&_svg]:size-3",
  },
}

export type CloseEditor = (options: { returnFocus: boolean }) => void

type NameEditorProps = {
  name: string
  layout: keyof typeof LAYOUTS
  icon?: ReactNode
  fieldLabel: string
  saveLabel: string
  onSave: (name: string) => void
  onClose: CloseEditor
}

export function NameEditor({
  name,
  layout,
  icon,
  fieldLabel,
  saveLabel,
  onSave,
  onClose,
}: NameEditorProps): React.JSX.Element {
  // The name can change elsewhere while the editor is open.
  const [initialName] = useState(name)
  const [draft, setDraft] = useState(name)
  const editorRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const styles = LAYOUTS[layout]
  const buttonStyle = cn(
    "text-muted-foreground hover:bg-secondary hover:text-primary flex shrink-0 items-center justify-center rounded-md transition-colors",
    styles.button
  )

  useEffect(() => {
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [])

  const saveAndClose: CloseEditor = (options) => {
    onClose(options)
    const newName = draft.trim()
    if (newName && newName !== initialName.trim()) onSave(newName)
  }

  useClickOutside(editorRef, () => saveAndClose({ returnFocus: false }))

  return (
    <div
      role="group"
      ref={editorRef}
      className={cn("flex items-center", styles.editor)}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        event.stopPropagation()
        if (event.key !== "Escape" || event.nativeEvent.isComposing) return
        event.preventDefault()
        onClose({ returnFocus: true })
      }}
    >
      {icon}
      <InputPrimitive
        ref={inputRef}
        aria-label={fieldLabel}
        value={draft}
        onValueChange={setDraft}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || event.nativeEvent.isComposing) return
          event.preventDefault()
          saveAndClose({ returnFocus: true })
        }}
        className="text-primary min-w-0 flex-1 bg-transparent outline-none"
      />
      <div className={cn("ml-2 flex", styles.actions)}>
        <ButtonPrimitive
          aria-label={saveLabel}
          className={buttonStyle}
          onClick={() => saveAndClose({ returnFocus: true })}
        >
          <CheckIcon aria-hidden weight="bold" />
        </ButtonPrimitive>
        <ButtonPrimitive
          aria-label="Cancel rename"
          className={buttonStyle}
          onClick={() => onClose({ returnFocus: true })}
        >
          <XIcon aria-hidden weight="bold" />
        </ButtonPrimitive>
      </div>
    </div>
  )
}
