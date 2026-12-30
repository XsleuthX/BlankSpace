import { createContext, useContext, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
// Keep type-specific editors next to their data logic, in one shared disclosure.
export const OptionsTarget = createContext<HTMLDivElement | null>(null)
export function Other({ children }: { children: ReactNode }) {
  const target = useContext(OptionsTarget)
  return target ? createPortal(children, target) : null
}
