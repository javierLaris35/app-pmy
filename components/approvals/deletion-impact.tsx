"use client";

import { ShieldCheck, Trash2 } from "lucide-react";
import type { ConsolidatedDeletionPreview } from "@/lib/services/approvals";

/** "Se borra / Se conserva" del borrado definitivo de un consolidado (las devoluciones se resuelven aparte). */
export function DeletionImpact({ deletion }: { deletion: ConsolidatedDeletionPreview }) {
  return (
    <div className="grid grid-cols-2 divide-x overflow-hidden rounded-lg border">
      <div className="p-3">
        <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-rose-700"><Trash2 className="h-3.5 w-3.5" />Se borra</p>
        <ul className="space-y-1 text-xs text-muted-foreground">{deletion.deleted.map((l) => <li key={l}>{l}</li>)}</ul>
      </div>
      <div className="bg-muted/30 p-3">
        <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-emerald-700"><ShieldCheck className="h-3.5 w-3.5" />Se conserva</p>
        <ul className="space-y-1 text-xs text-muted-foreground">{deletion.kept.map((l) => <li key={l}>{l}</li>)}</ul>
      </div>
    </div>
  );
}
