import { SearchX, TriangleAlert } from "lucide-react"
import { Pill, StatusPill } from "@/components/shared/status-pill"
import type { GuideAlert } from "@/lib/types/guide-status"
import { ALERTS, NOT_FOUND } from "@/lib/guide-status"

export function GuideStatusPill({ status }: { status: string }) {
  if (status === NOT_FOUND) {
    return <Pill icon={SearchX} className="bg-gray-50 text-gray-700 ring-1 ring-inset ring-gray-500/30">No encontrada</Pill>
  }
  return <StatusPill status={status} />
}

export function GuideAlertLabel({ alert }: { alert: GuideAlert }) {
  return (
    <div className="flex items-center gap-1 whitespace-nowrap text-xs font-medium text-amber-700" title={ALERTS[alert].help}>
      <TriangleAlert className="h-3 w-3 shrink-0" />
      {ALERTS[alert].label}
    </div>
  )
}
