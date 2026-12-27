import { Markdown } from "@/components/common/markdown"
import { Button } from "@/components/ui/button"
import { getAttachmentSrc } from "@/lib/attachment-url"
import type { Attachment } from "@/lib/message-utils"
import { cn } from "@/lib/utils"
import { Button as ButtonPrimitive } from "@ui-sdk/react/button"
import { Textarea } from "@ui-sdk/react/textarea"
import Image from "next/image"
import { useRef, useState } from "react"
import type { Components } from "streamdown"
import { ImageLightbox } from "./image-lightbox"
import { MessageControls } from "./message-controls"

const BUBBLE = "bg-accent rounded-3xl px-5 py-2.5"

const PLAIN_COMPONENTS: Components = {
  h1: "p",
  h2: "p",
  h3: "p",
  h4: "p",
  h5: "p",
  h6: "p",
  inlineCode: ({ children }) => children,
  pre: ({ children }) => <p className="whitespace-pre-wrap">{children}</p>,
}

function AttachedFile({
  attachment: { url, name, contentType },
}: {
  attachment: Attachment
}): React.JSX.Element {
  const extension =
    name.match(/\.([a-z0-9]{1,6})$/i)?.[1] ?? contentType.split("/").pop()

  return (
    <div className="flex max-w-full flex-col items-end gap-1">
      {contentType.startsWith("image/") && (
        <ImageLightbox src={getAttachmentSrc(url)} alt={name}>
          <ButtonPrimitive
            type="button"
            className="cursor-zoom-in overflow-hidden rounded-md"
          >
            {/* Next's image optimizer has no session and caches publicly. */}
            <Image
              unoptimized
              src={getAttachmentSrc(url)}
              alt={name}
              width={160}
              height={112}
              className="h-28 w-40 object-cover"
            />
          </ButtonPrimitive>
        </ImageLightbox>
      )}
      <span className="bg-muted flex max-w-full items-center gap-2 rounded-xl border px-3 py-2 text-sm">
        <span className="text-muted-foreground max-w-20 shrink-0 truncate text-xs uppercase">
          {extension}
        </span>
        <span className="truncate" title={name}>
          {name}
        </span>
      </span>
    </div>
  )
}

function EditBox({
  initialText,
  width,
  hasLaterMessages,
  onCancel,
  onSave,
}: {
  initialText: string
  width: number
  hasLaterMessages: boolean
  onCancel: () => void
  onSave?: (text: string) => void
}): React.JSX.Element {
  const [text, setText] = useState(initialText)
  const canSave = Boolean(onSave && text.trim())
  const save = () => {
    if (canSave) onSave?.(text)
  }

  return (
    <div
      className={cn(BUBBLE, "max-w-full min-w-[180px] space-y-2")}
      style={{ width }}
    >
      <Textarea
        autoFocus
        autoResize
        aria-label="Edit message"
        className="block w-full resize-none bg-transparent outline-none"
        value={text}
        onValueChange={setText}
        submitShortcut="enter"
        onSubmit={save}
        onKeyDown={(event) => {
          if (event.key === "Escape" && !event.nativeEvent.isComposing)
            onCancel()
        }}
      />
      {hasLaterMessages && (
        <p className="text-muted-foreground text-xs">
          Saving replaces all later messages.
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button size="sm" disabled={!canSave} onClick={save}>
          Save
        </Button>
      </div>
    </div>
  )
}

type MessageUserProps = {
  id: string
  children: string
  copied: boolean
  copyToClipboard: () => void
  canChangeMessages?: boolean
  onEdit: (id: string, text: string) => void
  onDelete: (id: string) => void
  attachments?: Attachment[]
  hasLaterMessages?: boolean
}

export function MessageUser({
  id,
  children,
  copied,
  copyToClipboard,
  canChangeMessages = true,
  onEdit,
  onDelete,
  attachments = [],
  hasLaterMessages = false,
}: MessageUserProps): React.JSX.Element {
  const bubbleRef = useRef<HTMLDivElement>(null)
  // The edit box keeps the width the bubble had. Undefined while not editing.
  const [editWidth, setEditWidth] = useState<number>()

  return (
    <div className="flex flex-col items-end">
      {attachments.length > 0 && (
        <div className="mb-2 flex max-w-full flex-col items-end gap-2">
          {attachments.map((attachment) => (
            <AttachedFile key={attachment.url} attachment={attachment} />
          ))}
        </div>
      )}
      {editWidth === undefined ? (
        <>
          <div ref={bubbleRef} className={cn(BUBBLE, "mb-0.5 max-w-[70%]")}>
            <Markdown
              isUserMessage
              components={PLAIN_COMPONENTS}
              className="prose-ul:list-['-_'] prose-ul:ps-0 prose-ol:ps-0 prose-li:my-0 prose-li:py-0 prose-li:ps-0 break-words marker:text-current"
            >
              {children}
            </Markdown>
          </div>
          <MessageControls
            copied={copied}
            onCopy={copyToClipboard}
            onEdit={() => setEditWidth(bubbleRef.current?.offsetWidth)}
            onDelete={canChangeMessages ? () => onDelete(id) : undefined}
          />
        </>
      ) : (
        <EditBox
          initialText={children}
          width={editWidth}
          hasLaterMessages={hasLaterMessages}
          onCancel={() => setEditWidth(undefined)}
          onSave={
            canChangeMessages
              ? (text) => {
                  setEditWidth(undefined)
                  onEdit(id, text)
                }
              : undefined
          }
        />
      )}
    </div>
  )
}
