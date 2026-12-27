"use client"

import { Button } from "@/components/ui/button"
import { SUGGESTIONS } from "@/lib/config"
import {
  AnimatePresence,
  m,
  MotionConfig,
  useIsPresent,
  useReducedMotion,
} from "motion/react"
import { useCallback, useState, type ComponentProps, type Ref } from "react"

type Topic = (typeof SUGGESTIONS)[number]

const RESIZE_SECONDS = 0.25
const FADE_SECONDS = 0.2
const ITEM_DELAY_SECONDS = 0.03

const BELOW = { opacity: 0, y: 8, filter: "blur(4px)" }
const IN_PLACE = { opacity: 1, y: 0, filter: "blur(0px)" }
const ABOVE = { opacity: 0, y: -8, filter: "blur(4px)" }

type SuggestionsProps = {
  onSelect: (prompt: string) => void
  ref?: Ref<HTMLDivElement>
}

export function Suggestions({
  onSelect,
  ref,
}: SuggestionsProps): React.JSX.Element {
  const isPresent = useIsPresent()
  const [topic, setTopic] = useState<Topic>()
  const [height, setHeight] = useState<number>()
  const shouldReduceMotion = useReducedMotion()

  const trackHeight = useCallback((content: HTMLDivElement) => {
    const observer = new ResizeObserver(() => setHeight(content.offsetHeight))
    observer.observe(content)
    return () => observer.disconnect()
  }, [])

  return (
    <MotionConfig skipAnimations={shouldReduceMotion ?? false}>
      <m.div
        ref={ref}
        inert={!isPresent}
        exit={{ opacity: 0, transition: { duration: 0.12 } }}
        className="overflow-hidden"
        initial={false}
        animate={{ height: height ?? "auto" }}
        transition={{ duration: RESIZE_SECONDS }}
      >
        <div ref={trackHeight} className="relative">
          <AnimatePresence initial={false} mode="popLayout">
            {topic ? (
              <View key={topic.label} className="flex flex-col items-start">
                <Button
                  variant="ghost"
                  size="sm"
                  className="mx-2 mt-1"
                  onClick={() => setTopic(undefined)}
                >
                  All topics
                </Button>
                <div className="flex max-h-[35dvh] w-full flex-col gap-1 overflow-y-auto px-2 py-1">
                  {topic.items.map((prompt, index) => (
                    <Item key={prompt} index={index}>
                      <Button
                        variant="ghost"
                        className="text-muted-foreground hover:text-muted-foreground h-auto w-full justify-start rounded-xl px-3 py-2 text-left font-normal whitespace-normal"
                        onClick={() => {
                          onSelect(prompt)
                          setTopic(undefined)
                        }}
                      >
                        <Prompt text={prompt} highlight={topic.highlight} />
                      </Button>
                    </Item>
                  ))}
                </div>
              </View>
            ) : (
              <View
                key="topics"
                className="mx-auto flex gap-2 overflow-x-auto px-2 py-1 [scrollbar-width:none] md:max-w-lg md:flex-wrap md:justify-center [&::-webkit-scrollbar]:hidden"
              >
                {SUGGESTIONS.map((suggestion, index) => (
                  <Item
                    key={suggestion.label}
                    index={index}
                    className="shrink-0"
                  >
                    <Button
                      variant="outline"
                      size="lg"
                      className="rounded-full capitalize"
                      onClick={() => setTopic(suggestion)}
                    >
                      <suggestion.icon aria-hidden />
                      {suggestion.label}
                    </Button>
                  </Item>
                ))}
              </View>
            )}
          </AnimatePresence>
        </div>
      </m.div>
    </MotionConfig>
  )
}

function View(props: ComponentProps<typeof m.div>) {
  const isPresent = useIsPresent()
  return (
    <m.div
      inert={!isPresent}
      initial={false}
      animate={IN_PLACE}
      exit={ABOVE}
      transition={{ duration: FADE_SECONDS }}
      {...props}
    />
  )
}

type ItemProps = ComponentProps<typeof m.div> & { index: number }

function Item({ index, ...props }: ItemProps) {
  return (
    <m.div
      initial={BELOW}
      animate={IN_PLACE}
      transition={{
        duration: FADE_SECONDS,
        delay: index * ITEM_DELAY_SECONDS,
      }}
      {...props}
    />
  )
}

function Prompt({ text, highlight }: { text: string; highlight: string }) {
  const isHighlighted = text.toLowerCase().startsWith(highlight.toLowerCase())
  if (!isHighlighted) return text
  return (
    <span>
      <span className="text-primary font-medium">
        {text.slice(0, highlight.length)}
      </span>
      {text.slice(highlight.length)}
    </span>
  )
}
