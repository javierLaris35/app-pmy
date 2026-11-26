"use client";

import { PmyLoader, PmySpinner } from "@/components/ui/pmy-loader";
import { useEffect, useState } from "react";
import { Panel, PanelHeader, PanelTitle, PanelDescription, PanelContent } from "@/components/ui/panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Save } from "lucide-react";
import { toast } from "@/lib/toast";
import { getCompanySettings, updateCompanySettings, type CompanySettings } from "@/lib/services/company-settings";

const EMPTY: CompanySettings = { name: "", taxId: "", address: "", phone: "", email: "", website: "" };

const FIELDS: { key: keyof CompanySettings; label: string; full?: boolean; type?: string }[] = [
  { key: "name", label: "Nombre de la Empresa", full: true },
  { key: "taxId", label: "RFC" },
  { key: "phone", label: "Teléfono" },
  { key: "address", label: "Dirección", full: true },
  { key: "email", label: "Correo Electrónico", type: "email" },
  { key: "website", label: "Sitio Web" },
];

export function CompanyPanel() {
  const [data, setData] = useState<CompanySettings>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getCompanySettings()
      .then((d) => setData({ ...EMPTY, ...d }))
      .catch(() => toast.error("No se pudo cargar la información de la empresa."))
      .finally(() => setLoading(false));
  }, []);

  const set = (k: keyof CompanySettings, v: string) => setData((p) => ({ ...p, [k]: v }));

  const handleSave = async () => {
    setSaving(true);
    try {
      const saved = await updateCompanySettings(data);
      setData({ ...EMPTY, ...saved });
      toast.success("Información de la empresa actualizada.");
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "No se pudo guardar.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Panel>
      <PanelHeader>
        <PanelTitle>Información de la Empresa</PanelTitle>
        <PanelDescription>Estos datos se usan en encabezados, PDFs y correos del sistema.</PanelDescription>
      </PanelHeader>
      <PanelContent>
        {loading ? (
          <PmyLoader size="sm" className="h-40 py-0" />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {FIELDS.map((f) => (
              <div key={f.key} className={`space-y-2 ${f.full ? "md:col-span-2" : ""}`}>
                <Label htmlFor={f.key}>{f.label}</Label>
                <Input
                  id={f.key}
                  type={f.type || "text"}
                  value={(data[f.key] as string) ?? ""}
                  onChange={(e) => set(f.key, e.target.value)}
                />
              </div>
            ))}
          </div>
        )}
      </PanelContent>
      <div className="flex justify-end border-t bg-muted/20 px-4 py-3 sm:px-6">
        <Button onClick={handleSave} disabled={loading || saving}>
          {saving ? <PmySpinner className="mr-2 h-4 w-4" /> : <Save className="mr-2 h-4 w-4" />}
          Guardar Cambios
        </Button>
      </div>
    </Panel>
  );
}
