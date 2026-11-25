"use client";

import { PmyLoader, PmySpinner } from "@/components/ui/pmy-loader";
import { useEffect, useMemo, useState } from "react";
import { CardDescription, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Panel, PanelHeader, PanelTitle, PanelDescription, PanelContent } from "@/components/ui/panel";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Plus, Save, Shield, Trash2, Lock, Search, UserCog, Building2,
  ChevronRight, ChevronsDownUp, ChevronsUpDown, AlertTriangle, X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "@/lib/toast";
import {
  getPermissions, getRoles, createRole, deleteRole, setRolePermissions,
  getUserPermissions, setUserPermissions,
  getUserSubsidiaries, setUserSubsidiaries,
  type RbacPermission, type RbacRole, type PermissionEffect, type UserSubsidiariesInfo,
} from "@/lib/services/rbac";
import { getUsers } from "@/lib/services/users";
import { SucursalSelector } from "@/components/sucursal-selector";

/* ================= Helpers de UI compartidos ================= */

/** Chip de filtro rápido (tono primario / permitir / denegar). */
function QuickChip({
  active, tone = "primary", onClick, children,
}: {
  active: boolean; tone?: "primary" | "allow" | "deny"; onClick: () => void; children: React.ReactNode;
}) {
  const onCls =
    tone === "allow" ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-400"
    : tone === "deny" ? "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-400"
    : "border-primary/30 bg-primary/10 text-primary";
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
        active ? onCls : "border-input text-muted-foreground hover:bg-muted",
      )}
    >
      {children}
    </button>
  );
}

/** Control segmentado tri-estado: Heredado / Permitir / Denegar. */
function TriState({
  inherited, value, onChange,
}: {
  inherited: boolean; value: "inherit" | "allow" | "deny"; onChange: (v: "inherit" | "allow" | "deny") => void;
}) {
  const base = "px-2.5 py-1.5 text-xs font-medium border-l first:border-l-0 transition-colors whitespace-nowrap";
  const idle = "bg-background text-muted-foreground hover:bg-muted/70";
  return (
    <div className="inline-flex shrink-0 overflow-hidden rounded-md border">
      <button type="button" onClick={() => onChange("inherit")}
        className={cn(base, value === "inherit" ? "bg-muted text-foreground" : idle)}>
        {inherited ? "Heredado ✓" : "Heredado —"}
      </button>
      <button type="button" onClick={() => onChange("allow")}
        className={cn(base, value === "allow"
          ? "bg-emerald-50 text-emerald-700 shadow-[inset_0_0_0_1px_theme(colors.emerald.300)] dark:bg-emerald-950/40 dark:text-emerald-400 dark:shadow-[inset_0_0_0_1px_theme(colors.emerald.800)]"
          : idle)}>
        Permitir
      </button>
      <button type="button" onClick={() => onChange("deny")}
        className={cn(base, value === "deny"
          ? "bg-rose-50 text-rose-700 shadow-[inset_0_0_0_1px_theme(colors.rose.300)] dark:bg-rose-950/40 dark:text-rose-400 dark:shadow-[inset_0_0_0_1px_theme(colors.rose.900)]"
          : idle)}>
        Denegar
      </button>
    </div>
  );
}

/** Caja de grupo colapsable reutilizable. */
function GroupBox({
  name, right, open, onToggle, children,
}: {
  name: string; right?: React.ReactNode; open: boolean; onToggle: () => void; children: React.ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-lg border">
      <div className="flex items-center gap-2.5 bg-card px-3 py-2.5">
        <button type="button" onClick={onToggle} className="flex flex-1 items-center gap-2.5 text-left">
          <ChevronRight className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-90")} />
          <span className="flex-1 text-sm font-semibold">{name}</span>
        </button>
        {right}
      </div>
      {open && <div className="border-t p-1.5">{children}</div>}
    </div>
  );
}

function initialsOf(u: { name?: string; lastName?: string }) {
  const s = `${u.name?.[0] ?? ""}${u.lastName?.[0] ?? ""}`.toUpperCase();
  return s || "?";
}

/* ================= Panel raíz ================= */

export function PermissionsPanel() {
  const [groups, setGroups] = useState<Record<string, RbacPermission[]>>({});
  const [roles, setRoles] = useState<RbacRole[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = async () => {
    const [perm, rls] = await Promise.all([getPermissions(), getRoles()]);
    setGroups(perm.groups || {});
    setRoles(rls);
  };

  useEffect(() => {
    reload().catch(() => toast.error("No se pudieron cargar roles/permisos.")).finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <PmyLoader size="sm" className="h-48 py-0" />;
  }

  return (
    <Tabs defaultValue="roles" className="space-y-4">
      <TabsList>
        <TabsTrigger value="roles">Roles y permisos</TabsTrigger>
        <TabsTrigger value="user">Permisos por usuario</TabsTrigger>
      </TabsList>
      <TabsContent value="roles">
        <RolesMatrix groups={groups} roles={roles} reload={reload} />
      </TabsContent>
      <TabsContent value="user">
        <UserOverrides groups={groups} />
      </TabsContent>
    </Tabs>
  );
}

/* ============ Matriz Rol × Permiso ============ */
function RolesMatrix({ groups, roles, reload }: { groups: Record<string, RbacPermission[]>; roles: RbacRole[]; reload: () => Promise<void> }) {
  const [selectedId, setSelectedId] = useState<string>(roles[0]?.id ?? "");
  const [draft, setDraft] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [newRole, setNewRole] = useState({ key: "", name: "" });

  const [roleSearch, setRoleSearch] = useState("");
  const [permSearch, setPermSearch] = useState("");
  const [quick, setQuick] = useState<"all" | "active" | "inactive">("all");
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  const selected = roles.find((r) => r.id === selectedId) || roles[0];

  useEffect(() => {
    if (selected) setDraft(new Set(selected.permissionCodes));
  }, [selectedId, roles]); // eslint-disable-line react-hooks/exhaustive-deps

  const totalPerms = useMemo(() => Object.values(groups).reduce((n, p) => n + p.length, 0), [groups]);

  const toggle = (code: string) =>
    setDraft((prev) => {
      const n = new Set(prev);
      n.has(code) ? n.delete(code) : n.add(code);
      return n;
    });

  const toggleGroup = (perms: RbacPermission[], on: boolean) =>
    setDraft((prev) => {
      const n = new Set(prev);
      perms.forEach((p) => (on ? n.add(p.code) : n.delete(p.code)));
      return n;
    });

  const dirty = useMemo(() => {
    if (!selected) return false;
    const cur = new Set(selected.permissionCodes);
    if (cur.size !== draft.size) return true;
    for (const c of draft) if (!cur.has(c)) return true;
    return false;
  }, [draft, selected]);

  // Filtrado de permisos por búsqueda + chip rápido.
  const q = permSearch.trim().toLowerCase();
  const searchActive = q !== "" || quick !== "all";
  const matchesQuick = (code: string) => quick === "all" || (quick === "active" ? draft.has(code) : !draft.has(code));
  const filteredGroups = useMemo(() => {
    return Object.entries(groups)
      .map(([group, perms]) => {
        const rows = perms.filter(
          (p) => matchesQuick(p.code) && (q === "" || p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q)),
        );
        return { group, perms, rows };
      })
      .filter((g) => g.rows.length > 0);
  }, [groups, q, quick, draft]); // eslint-disable-line react-hooks/exhaustive-deps

  const filteredRoles = roles.filter((r) => r.name.toLowerCase().includes(roleSearch.trim().toLowerCase()));
  const isOpen = (group: string) => searchActive || !collapsed.has(group);
  const toggleCollapse = (group: string) =>
    setCollapsed((prev) => {
      const n = new Set(prev);
      n.has(group) ? n.delete(group) : n.add(group);
      return n;
    });
  const expandAll = () => setCollapsed(new Set());
  const collapseAll = () => setCollapsed(new Set(Object.keys(groups)));

  const save = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      await setRolePermissions(selected.id, [...draft]);
      await reload();
      toast.success(`Permisos de "${selected.name}" guardados.`);
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "No se pudieron guardar los permisos.");
    } finally {
      setSaving(false);
    }
  };

  const handleCreate = async () => {
    if (!newRole.key.trim() || !newRole.name.trim()) return;
    try {
      await createRole({ key: newRole.key.trim().toLowerCase(), name: newRole.name.trim() });
      setShowCreate(false);
      setNewRole({ key: "", name: "" });
      await reload();
      toast.success("Rol creado.");
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "No se pudo crear el rol.");
    }
  };

  const handleDelete = async (r: RbacRole) => {
    try {
      await deleteRole(r.id);
      await reload();
      if (selectedId === r.id) setSelectedId(roles[0]?.id ?? "");
      toast.success("Rol eliminado.");
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "No se pudo eliminar el rol.");
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-4">
      {/* Lista de roles */}
      <Panel className="h-fit">
        <PanelHeader className="block space-y-2.5">
          <div className="flex items-center justify-between">
            <PanelTitle className="flex items-center gap-2">
              Roles <Badge variant="secondary" className="tabular-nums">{roles.length}</Badge>
            </PanelTitle>
            <Button size="sm" variant="outline" onClick={() => setShowCreate(true)}><Plus className="h-4 w-4 mr-1" /> Nuevo</Button>
          </div>
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input value={roleSearch} onChange={(e) => setRoleSearch(e.target.value)} placeholder="Buscar rol…" className="h-8 pl-8 text-sm" />
          </div>
        </PanelHeader>
        <PanelContent className="p-2 sm:p-2 space-y-1 max-h-[65vh] overflow-y-auto scroll-soft">
          {filteredRoles.length === 0 ? (
            <p className="px-3 py-6 text-center text-xs text-muted-foreground">Sin coincidencias.</p>
          ) : filteredRoles.map((r) => {
            const active = selectedId === r.id;
            return (
              <div
                key={r.id}
                className={cn(
                  "flex items-center gap-1 rounded-md transition-colors",
                  active ? "bg-primary/10 ring-1 ring-primary/20" : "hover:bg-muted",
                )}
              >
                <button
                  onClick={() => setSelectedId(r.id)}
                  className={cn("flex-1 min-w-0 text-left px-3 py-2 text-sm flex items-center gap-2", active && "text-primary font-medium")}
                >
                  <span className="truncate">{r.name}</span>
                  <Badge variant={active ? "default" : "secondary"} className="ml-auto text-[10px] tabular-nums">{r.permissionCodes.length}</Badge>
                </button>
                {r.isSystem ? (
                  <Lock className="h-3.5 w-3.5 text-muted-foreground mr-2.5 shrink-0" aria-label="Rol del sistema" />
                ) : (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 mr-1 text-destructive/70 hover:text-destructive shrink-0"
                    onClick={() => handleDelete(r)}
                    title="Eliminar rol"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            );
          })}
        </PanelContent>
      </Panel>

      {/* Matriz de permisos del rol seleccionado */}
      <Panel>
        {/* Barra superior tipo banner */}
        <div className="border-b bg-muted/30 px-4 py-3 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="min-w-0">
              <CardTitle className="text-base flex items-center gap-2">
                <Shield className="h-4 w-4 text-primary" /> {selected?.name}
                {selected?.isSystem && <Badge variant="warning" className="text-[10px]">Rol del sistema</Badge>}
              </CardTitle>
              <CardDescription className="mt-0.5">
                <b className="text-foreground tabular-nums">{draft.size}</b> de {totalPerms} permisos activos
                {dirty && <span className="text-primary"> · cambios sin guardar</span>}
              </CardDescription>
            </div>
            <Button size="sm" onClick={save} disabled={!dirty || saving}>
              {saving ? <PmySpinner className="mr-2 h-4 w-4" /> : <Save className="mr-2 h-4 w-4" />} Guardar cambios
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input value={permSearch} onChange={(e) => setPermSearch(e.target.value)} placeholder="Buscar permiso…" className="h-8 pl-8 text-sm" />
            </div>
            <QuickChip active={quick === "all"} onClick={() => setQuick("all")}>Todos</QuickChip>
            <QuickChip active={quick === "active"} onClick={() => setQuick("active")}>Activos</QuickChip>
            <QuickChip active={quick === "inactive"} onClick={() => setQuick("inactive")}>Sin asignar</QuickChip>
            <div className="ml-auto flex gap-1">
              <Button variant="ghost" size="sm" className="h-8 px-2 text-xs text-muted-foreground" onClick={expandAll} title="Expandir todo">
                <ChevronsUpDown className="h-3.5 w-3.5" />
              </Button>
              <Button variant="ghost" size="sm" className="h-8 px-2 text-xs text-muted-foreground" onClick={collapseAll} title="Colapsar todo">
                <ChevronsDownUp className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>

        <PanelContent className="space-y-2.5 px-3 py-3 sm:px-4 sm:py-3 max-h-[65vh] overflow-y-auto scroll-soft">
          {filteredGroups.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">Ningún permiso coincide con el filtro.</p>
          ) : filteredGroups.map(({ group, perms, rows }) => {
            const activeN = perms.filter((p) => draft.has(p.code)).length;
            const allOn = activeN === perms.length;
            return (
              <GroupBox
                key={group}
                name={group}
                open={isOpen(group)}
                onToggle={() => toggleCollapse(group)}
                right={
                  <div className="flex items-center gap-3">
                    <span className="text-[11px] font-semibold text-muted-foreground tabular-nums">
                      <b className={cn(activeN > 0 && "text-primary")}>{activeN}</b>/{perms.length}
                    </span>
                    <Switch checked={allOn} onCheckedChange={(on) => toggleGroup(perms, on)} aria-label={`Marcar todo: ${group}`} />
                  </div>
                }
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                  {rows.map((p) => (
                    <label key={p.code} className="flex items-center gap-2.5 rounded-md px-2 py-2 text-sm cursor-pointer hover:bg-muted">
                      <Switch checked={draft.has(p.code)} onCheckedChange={() => toggle(p.code)} />
                      <span className="flex-1 min-w-0">
                        <span className="block truncate">{p.name}</span>
                        <span className="block font-mono text-[10px] text-muted-foreground truncate">{p.code}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </GroupBox>
            );
          })}
        </PanelContent>
      </Panel>

      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nuevo rol</DialogTitle>
            <DialogDescription>Crea un rol y luego asígnale permisos en la matriz.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Nombre</Label>
              <Input value={newRole.name} onChange={(e) => setNewRole((p) => ({ ...p, name: e.target.value }))} placeholder="Ej: Supervisor de bodega" />
            </div>
            <div className="space-y-2">
              <Label>Clave (key)</Label>
              <Input value={newRole.key} onChange={(e) => setNewRole((p) => ({ ...p, key: e.target.value }))} placeholder="Ej: supervisor_bodega" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCreate(false)}>Cancelar</Button>
            <Button onClick={handleCreate} disabled={!newRole.key.trim() || !newRole.name.trim()}>Crear</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ============ Permisos especiales por usuario ============ */
function UserOverrides({ groups }: { groups: Record<string, RbacPermission[]> }) {
  const [users, setUsers] = useState<any[]>([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [userId, setUserId] = useState<string>("");
  const [info, setInfo] = useState<{ roleKey?: string; rolePermissionCodes: string[]; overrides: { code: string; effect: PermissionEffect }[]; effective?: string[] } | null>(null);
  const [draft, setDraft] = useState<Record<string, PermissionEffect>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [subsInfo, setSubsInfo] = useState<UserSubsidiariesInfo | null>(null);
  const [subsIds, setSubsIds] = useState<string[]>([]);
  const [subsLoading, setSubsLoading] = useState(false);
  const [subsSaving, setSubsSaving] = useState(false);

  // Filtros del panel de permisos.
  const [permSearch, setPermSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "exceptions" | "allow" | "deny">("all");
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  // Mapa code -> {name, group} para el resumen de excepciones.
  const permByCode = useMemo(() => {
    const m: Record<string, { name: string; group: string }> = {};
    Object.entries(groups).forEach(([group, perms]) => perms.forEach((p) => (m[p.code] = { name: p.name, group })));
    return m;
  }, [groups]);

  useEffect(() => {
    getUsers().then(setUsers).catch(() => toast.error("No se pudieron cargar los usuarios.")).finally(() => setUsersLoading(false));
  }, []);

  useEffect(() => {
    if (!userId) { setInfo(null); return; }
    setLoading(true);
    getUserPermissions(userId)
      .then((d) => {
        setInfo(d);
        const m: Record<string, PermissionEffect> = {};
        d.overrides.forEach((o) => (m[o.code] = o.effect));
        setDraft(m);
      })
      .catch(() => toast.error("No se pudieron cargar los permisos del usuario."))
      .finally(() => setLoading(false));
  }, [userId]);

  useEffect(() => {
    if (!userId) { setSubsInfo(null); setSubsIds([]); return; }
    setSubsLoading(true);
    getUserSubsidiaries(userId)
      .then((d) => { setSubsInfo(d); setSubsIds(d.additionalSubsidiaryIds); })
      .catch(() => toast.error("No se pudieron cargar las sucursales del usuario."))
      .finally(() => setSubsLoading(false));
  }, [userId]);

  const saveSubsidiaries = async () => {
    setSubsSaving(true);
    try {
      const d = await setUserSubsidiaries(userId, subsIds);
      setSubsInfo(d);
      setSubsIds(d.additionalSubsidiaryIds);
      toast.success("Sucursales adicionales guardadas.");
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "No se pudieron guardar las sucursales.");
    } finally {
      setSubsSaving(false);
    }
  };

  const setEffect = (code: string, value: "inherit" | "allow" | "deny") =>
    setDraft((prev) => {
      const next = { ...prev };
      if (value === "inherit") delete next[code];
      else next[code] = value;
      return next;
    });

  const save = async () => {
    setSaving(true);
    try {
      const overrides = Object.entries(draft).map(([code, effect]) => ({ code, effect }));
      await setUserPermissions(userId, overrides);
      toast.success("Permisos especiales guardados.");
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "No se pudieron guardar.");
    } finally {
      setSaving(false);
    }
  };

  const roleCodes = new Set(info?.rolePermissionCodes || []);
  const overrideCount = Object.keys(draft).length;
  const effectiveCount = info ? new Set(info.effective ?? []).size : 0;
  const filtered = users.filter((u) =>
    `${u.name ?? ""} ${u.lastName ?? ""} ${u.email ?? ""}`.toLowerCase().includes(search.toLowerCase()),
  );
  const selectedUser = users.find((u) => u.id === userId);

  // Filtrado de permisos del usuario.
  const q = permSearch.trim().toLowerCase();
  const searchActive = q !== "" || filter !== "all";
  const matchesFilter = (code: string) => {
    if (filter === "all") return true;
    if (filter === "exceptions") return !!draft[code];
    return draft[code] === filter;
  };
  const filteredGroups = useMemo(() => {
    return Object.entries(groups)
      .map(([group, perms]) => {
        const rows = perms.filter(
          (p) => matchesFilter(p.code) && (q === "" || p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q)),
        );
        const exceptions = perms.filter((p) => !!draft[p.code]).length;
        return { group, rows, exceptions };
      })
      .filter((g) => g.rows.length > 0);
  }, [groups, q, filter, draft]); // eslint-disable-line react-hooks/exhaustive-deps

  const isOpen = (group: string) => searchActive || !collapsed.has(group);
  const toggleCollapse = (group: string) =>
    setCollapsed((prev) => {
      const n = new Set(prev);
      n.has(group) ? n.delete(group) : n.add(group);
      return n;
    });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-4">
      {/* Lista de usuarios */}
      <Panel className="h-fit">
        <PanelHeader className="block space-y-2">
          <div className="flex items-center justify-between">
            <PanelTitle>Usuarios</PanelTitle>
            <Badge variant="secondary" className="tabular-nums">{users.length}</Badge>
          </div>
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por nombre o correo…" className="h-8 pl-8 text-sm" />
          </div>
        </PanelHeader>
        <PanelContent className="p-2 sm:p-2 max-h-[62vh] overflow-y-auto scroll-soft space-y-0.5">
          {usersLoading ? (
            <div className="flex h-24 items-center justify-center text-muted-foreground"><PmySpinner className="h-4 w-4" /></div>
          ) : filtered.length === 0 ? (
            <p className="text-xs text-muted-foreground px-3 py-4 text-center">Sin coincidencias.</p>
          ) : (
            filtered.map((u) => {
              const active = u.id === userId;
              return (
                <button
                  key={u.id}
                  onClick={() => setUserId(u.id)}
                  className={cn(
                    "w-full flex items-center gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors",
                    active ? "bg-primary/10 ring-1 ring-primary/20" : "hover:bg-muted",
                  )}
                >
                  <Avatar className="h-8 w-8">
                    <AvatarFallback className={cn("text-[11px] font-semibold", active ? "bg-primary text-primary-foreground" : "bg-primary/10 text-primary")}>
                      {initialsOf(u)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className={cn("text-sm truncate", active ? "font-medium text-primary" : "")}>{u.name} {u.lastName}</p>
                    <p className="text-[11px] text-muted-foreground truncate">{u.email}</p>
                  </div>
                  {u.role && <Badge variant="outline" className="text-[10px] shrink-0">{u.role}</Badge>}
                </button>
              );
            })
          )}
        </PanelContent>
      </Panel>

      {/* Detalle del usuario seleccionado */}
      <div className="space-y-3">
        {!userId ? (
          <Panel>
            <PanelContent className="flex flex-col items-center justify-center gap-2 py-16 sm:py-16 text-center">
              <UserCog className="h-8 w-8 text-muted-foreground/60" />
              <p className="text-sm text-muted-foreground">Elige un usuario de la lista para ver sus sucursales y permisos especiales.</p>
            </PanelContent>
          </Panel>
        ) : (
          <>
            {/* Cabecera del usuario */}
            <Panel>
              <PanelHeader className="flex-row items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar className="h-10 w-10">
                    <AvatarFallback className="bg-primary/10 text-primary font-semibold">{selectedUser ? initialsOf(selectedUser) : "?"}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <PanelTitle className="flex items-center gap-2">
                      {selectedUser ? `${selectedUser.name} ${selectedUser.lastName}` : "Usuario"}
                      {(info?.roleKey ?? selectedUser?.role) && <Badge variant="outline" className="text-[10px]">{info?.roleKey ?? selectedUser?.role}</Badge>}
                    </PanelTitle>
                    <PanelDescription className="mt-0.5 truncate">
                      {effectiveCount > 0 && <><b className="text-foreground tabular-nums">{effectiveCount}</b> permisos efectivos · </>}
                      <b className="text-foreground tabular-nums">{overrideCount}</b> excepción(es){selectedUser?.email ? ` · ${selectedUser.email}` : ""}
                    </PanelDescription>
                  </div>
                </div>
              </PanelHeader>
            </Panel>

            {/* Sucursales */}
            <Panel>
              <PanelHeader className="flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="min-w-0">
                  <PanelTitle className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-primary" /> Sucursales
                  </PanelTitle>
                  <PanelDescription>
                    Principal: {subsInfo?.mainSubsidiary ? (
                      <>
                        <strong>{subsInfo.mainSubsidiary.name}</strong>{" "}
                        <Badge variant="secondary" className="text-[10px] align-middle">Principal</Badge>
                      </>
                    ) : "—"} · Elige las adicionales que este usuario podrá ver/operar.
                  </PanelDescription>
                </div>
                <Button size="sm" onClick={saveSubsidiaries} disabled={subsSaving || subsLoading}>
                  {subsSaving ? <PmySpinner className="mr-2 h-4 w-4" /> : <Save className="mr-2 h-4 w-4" />} Guardar
                </Button>
              </PanelHeader>
              <PanelContent className="p-4 sm:p-4">
                {subsLoading ? (
                  <div className="flex h-16 items-center justify-center text-muted-foreground"><PmySpinner className="h-5 w-5 mr-2" /> Cargando…</div>
                ) : (
                  <SucursalSelector
                    multi
                    value={subsIds}
                    onValueChange={(v) => setSubsIds(Array.isArray(v) ? (v as string[]).filter((id) => id !== subsInfo?.mainSubsidiary?.id) : [])}
                  />
                )}
              </PanelContent>
            </Panel>

            {/* Permisos especiales */}
            <Panel>
              <div className="border-b bg-muted/30 px-4 py-3 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="min-w-0">
                    <CardTitle className="text-base flex items-center gap-2">
                      <UserCog className="h-4 w-4 text-primary" /> Permisos especiales
                    </CardTitle>
                    <CardDescription className="mt-0.5">Concede o revoca permisos por encima del rol. Heredado → Permitir → Denegar.</CardDescription>
                  </div>
                  <Button size="sm" onClick={save} disabled={saving}>
                    {saving ? <PmySpinner className="mr-2 h-4 w-4" /> : <Save className="mr-2 h-4 w-4" />} Guardar
                  </Button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 min-w-[180px]">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                    <Input value={permSearch} onChange={(e) => setPermSearch(e.target.value)} placeholder="Buscar permiso…" className="h-8 pl-8 text-sm" />
                  </div>
                  <QuickChip active={filter === "all"} onClick={() => setFilter("all")}>Todos</QuickChip>
                  <QuickChip active={filter === "exceptions"} onClick={() => setFilter("exceptions")}>
                    Solo excepciones {overrideCount > 0 && <b className="tabular-nums">{overrideCount}</b>}
                  </QuickChip>
                  <QuickChip tone="allow" active={filter === "allow"} onClick={() => setFilter("allow")}>Concedidos</QuickChip>
                  <QuickChip tone="deny" active={filter === "deny"} onClick={() => setFilter("deny")}>Denegados</QuickChip>
                </div>
              </div>

              <PanelContent className="px-3 py-3 sm:px-4 sm:py-3 max-h-[62vh] overflow-y-auto scroll-soft">
                {loading ? (
                  <PmyLoader size="sm" className="h-32 py-0" />
                ) : (
                  <div className="space-y-3">
                    {/* Leyenda */}
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                      <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-muted-foreground" /> Heredado del rol</span>
                      <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-600" /> Permitir (concede)</span>
                      <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-rose-600" /> Denegar (revoca)</span>
                    </div>

                    {/* Resumen de excepciones */}
                    {overrideCount > 0 && (
                      <div className="overflow-hidden rounded-lg border">
                        <div className="flex items-center gap-2 bg-muted px-3 py-2 text-xs font-semibold">
                          <AlertTriangle className="h-3.5 w-3.5" /> Resumen de excepciones ({overrideCount})
                        </div>
                        {Object.entries(draft).map(([code, effect]) => (
                          <div key={code} className="flex items-center gap-2.5 border-t px-3 py-2 text-sm">
                            <Badge
                              className={cn(
                                "text-[10px] shrink-0",
                                effect === "allow"
                                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-400"
                                  : "bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-400",
                              )}
                            >
                              {effect === "allow" ? "Permitir" : "Denegar"}
                            </Badge>
                            <span className="flex-1 min-w-0 truncate">
                              {permByCode[code]?.name ?? code}
                              <span className="ml-1.5 font-mono text-[10px] text-muted-foreground">{code}</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => setEffect(code, "inherit")}
                              className="text-muted-foreground hover:text-foreground shrink-0"
                              title="Quitar excepción (volver a heredado)"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Grupos */}
                    {filteredGroups.length === 0 ? (
                      <p className="py-10 text-center text-sm text-muted-foreground">
                        {filter === "exceptions" ? "Este usuario no tiene excepciones sobre su rol." : "Ningún permiso coincide con el filtro."}
                      </p>
                    ) : filteredGroups.map(({ group, rows, exceptions }) => (
                      <GroupBox
                        key={group}
                        name={group}
                        open={isOpen(group)}
                        onToggle={() => toggleCollapse(group)}
                        right={
                          <span className="text-[11px] font-semibold text-muted-foreground tabular-nums">
                            {exceptions > 0 ? <><b className="text-primary">{exceptions}</b> excepción(es)</> : "sin excepciones"}
                          </span>
                        }
                      >
                        <div className="space-y-1">
                          {rows.map((p) => {
                            const val = (draft[p.code] ?? "inherit") as "inherit" | "allow" | "deny";
                            return (
                              <div key={p.code} className="flex items-center justify-between gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-muted">
                                <span className="flex-1 min-w-0">
                                  <span className="block truncate">{p.name}</span>
                                  <span className="block font-mono text-[10px] text-muted-foreground truncate">{p.code}</span>
                                </span>
                                <TriState inherited={roleCodes.has(p.code)} value={val} onChange={(v) => setEffect(p.code, v)} />
                              </div>
                            );
                          })}
                        </div>
                      </GroupBox>
                    ))}
                  </div>
                )}
              </PanelContent>
            </Panel>
          </>
        )}
      </div>
    </div>
  );
}
