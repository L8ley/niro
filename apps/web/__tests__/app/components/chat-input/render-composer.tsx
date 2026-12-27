import { ChatInput } from "@/app/components/chat-input/chat-input"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen } from "@testing-library/react"
import { useState, type ComponentProps } from "react"
import { vi } from "vitest"

type ChatInputProps = ComponentProps<typeof ChatInput>

export const messageBox = () =>
  screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Message" })

export function renderComposer({
  value: initialValue = "",
  files: initialFiles = [],
  ...initialProps
}: Partial<ChatInputProps> & Pick<ChatInputProps, "selectedModel">) {
  const queryClient = new QueryClient()
  const onSend = vi.fn<(message: string) => void>()
  const onFileUpload = vi.fn<ChatInputProps["onFileUpload"]>()
  const onFileRemove = vi.fn<ChatInputProps["onFileRemove"]>()
  const setEnableSearch = vi.fn<ChatInputProps["setEnableSearch"]>()

  function Composer(
    props: Partial<ChatInputProps> & Pick<ChatInputProps, "selectedModel">
  ) {
    const [value, setValue] = useState(initialValue)
    const [files, setFiles] = useState(initialFiles)
    return (
      <QueryClientProvider client={queryClient}>
        <ChatInput
          value={value}
          onValueChange={setValue}
          onSend={() => onSend(value)}
          files={files}
          onFileUpload={(added) => {
            onFileUpload(added)
            setFiles((current) => [...current, ...added])
          }}
          onFileRemove={(removed) => {
            onFileRemove(removed)
            setFiles((current) => current.filter((file) => file !== removed))
          }}
          onSelectModel={vi.fn()}
          isUserAuthenticated
          stop={vi.fn()}
          status="ready"
          setEnableSearch={setEnableSearch}
          enableSearch={false}
          {...props}
        />
      </QueryClientProvider>
    )
  }

  const view = render(<Composer {...initialProps} />)
  return {
    onSend,
    onFileUpload,
    onFileRemove,
    setEnableSearch,
    update: (props: Partial<ChatInputProps>) =>
      view.rerender(<Composer {...initialProps} {...props} />),
    unmount: view.unmount,
  }
}
