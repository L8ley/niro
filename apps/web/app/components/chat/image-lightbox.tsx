"use client"

import { DialogContent, DialogTitle } from "@/components/ui/dialog"
import { X } from "@phosphor-icons/react"
import { Dialog, DialogClose, DialogTrigger } from "@ui-sdk/react/dialog"

export function ImageLightbox({
  src,
  alt,
  children,
}: {
  src: string
  alt: string
  children: React.ReactElement<Record<string, unknown>>
}) {
  return (
    <Dialog>
      <DialogTrigger render={children} />
      <DialogContent
        showCloseButton={false}
        className="w-auto max-w-[90vw] border-none bg-transparent p-0 sm:max-w-[90vw]"
      >
        <DialogTitle className="sr-only">{alt}</DialogTitle>
        {/* eslint-disable-next-line @next/next/no-img-element -- full-size remote image, no next/image optimizer */}
        <img
          src={src}
          alt={alt}
          className="max-h-[90vh] max-w-[90vw] rounded-2xl object-contain"
        />
        <DialogClose className="absolute top-3 right-3 flex size-9 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md transition-colors hover:bg-black/70">
          <X className="size-4" />
          <span className="sr-only">Close</span>
        </DialogClose>
      </DialogContent>
    </Dialog>
  )
}
