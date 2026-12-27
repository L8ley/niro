import * as React from "react"
import type { SVGProps } from "react"

export function NiroIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={80}
      height={80}
      viewBox="0 0 375 375"
      className="bg-primary"
      {...props}
    >
      <image
        href="/NiroLogo.svg"
        width="375"
        height="375"
        preserveAspectRatio="xMidYMid meet"
        className="dark:hidden"
      />
      <image
        href="/NiroLogo-dark.svg"
        width="375"
        height="375"
        preserveAspectRatio="xMidYMid meet"
        className="hidden dark:inline"
      />
    </svg>
  )
}
