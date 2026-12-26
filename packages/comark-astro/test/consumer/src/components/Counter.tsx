import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'

interface Props {
  initial: number
  label: string
  children?: ReactNode
}

export default function Counter({ initial, label, children }: Props) {
  const [count, setCount] = useState(initial)
  const [hydrated, setHydrated] = useState(false)
  useEffect(() => setHydrated(true), [])
  return (
    <div
      data-counter
      data-hydrated={String(hydrated)}
    >
      <div>{children}</div>
      <button onClick={() => setCount((value) => value + 1)}>
        {label}: {count}
      </button>
    </div>
  )
}
