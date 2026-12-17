"use client"

import * as React from "react"
import { createPortal } from "react-dom"
import { cn } from "@/lib/utils"

/**
 * Panel lateral (derecha) que no tapa la pantalla de atrás por completo.
 * Se apilan: el historial de una guía se abre encima del panel de detalle,
 * y Esc / clic fuera cierra solo el de arriba (`level` mayor).
 */
export function SidePanel({
  open, onClose, level = 1, widthClass = "w-[920px]", label, children,
}: {
  open: boolean
  onClose: () => void
  level?: 1 | 2
  widthClass?: string
  label: string
  children: React.ReactNode
}) {
  const ref = React.useRef<HTMLElement>(null)
  const [mounted, setMounted] = React.useState(false)
  React.useEffect(() => setMounted(true), [])

  React.useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return
      // Solo el panel de arriba responde a Esc.
      const top = document.querySelectorAll("[data-side-panel-open]")
      if (top[top.length - 1] === ref.current) { e.stopPropagation(); onClose() }
    }
    document.addEventListener("keydown", onKey)
    ref.current?.focus()
    return () => document.removeEventListener("keydown", onKey)
  }, [open, onClose])

  if (!mounted) return null
  const z = level === 2 ? "z-[71]" : "z-[61]"
  return createPortal(
    <>
      <div
        aria-hidden
        onClick={onClose}
        className={cn("fixed inset-0 bg-slate-900/20 transition-opacity", level === 2 ? "z-[70]" : "z-[60]", open ? "opacity-100" : "pointer-events-none opacity-0")}
      />
      <aside
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        {...(open ? { "data-side-panel-open": "" } : {})}
        className={cn(
          "fixed right-0 top-0 flex h-screen max-w-full flex-col border-l bg-background shadow-2xl outline-none transition-transform duration-200 motion-reduce:transition-none",
          widthClass, z, open ? "translate-x-0" : "translate-x-full",
        )}
      >
        {open && children}
      </aside>
    </>,
    document.body,
  )
}
