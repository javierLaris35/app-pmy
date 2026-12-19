import { InventoryType } from "@/components/operaciones/inventory/inventory-form"

export type Subsidiary = {
  id?: string
  name: string
  address?: string
  phone?: string
  officeManager: string
  managerPhone?: string
  fedexCostPackage: number
  dhlCostPackage: number
  chargeCost: number
  /** Costo de carga de 1.5 toneladas. 0 = no aplica (switch oculto en el wizard). */
  chargeCostHalfTon?: number
  /** Sobreprecio de carga F2 normal en domingo/festivo. 0 = no aplica (usa chargeCost). */
  chargeCostSundayHoliday?: number
  /** Sobreprecio de carga 1.5 ton en domingo/festivo. 0 = no aplica (usa chargeCostHalfTon). */
  chargeCostHalfTonSundayHoliday?: number
  active: boolean
  officeEmail?: string
  officeEmailToCopy?: string
  tycoAmount: number;
  airportAmount: number;
  secondAbordAmount: number;
  isWarehouse: boolean
  createdBy?: string;
  zoneId?: string | null
  zone?: Zone | null
  // Geolocalización para el mapa del dashboard.
  state?: string
  latitude?: number | null
  longitude?: number | null
  // Config operativa por sucursal (antes hardcodeada en el backend)
  monitorFedexCode67?: boolean
  monitorFedexCode44?: boolean
  trackFedexExternalDelivery?: boolean
  forceFedexStatusOverride?: boolean
  /** Procesar eventos FedEx pre-registro del mismo día (sucursales que operan desde bodega FedEx: Hermosillo/Cabos). */
  allowSameDayPreRegistrationFedexEvents?: boolean
  /** Ordenar las salidas a ruta por código postal (escaneo/PDF/Excel). */
  sortDispatchByPostalCode?: boolean
  /** Agrupar las salidas a ruta por paquetería (FedEx y luego DHL), CP dentro de cada una. */
  sortDispatchByCarrier?: boolean
  /** Validar los paquetes de salida a ruta por lista (batch) en vez de uno-por-uno. */
  validateDispatchByList?: boolean
  // Reglas de ingreso por sucursal.
  chargeDex03?: boolean
  chargeDex07?: boolean
  chargeDex08?: boolean
  chargeDelivered?: boolean
  generateDhlIncomeOnDelivery?: boolean
  countTransfersAsIncome?: boolean
  /** Cierre de ruta: permitir cerrar aunque haya paquetes en "otros estatus" (hoy solo Hermosillo). */
  allowRouteClosureWithOtherStatus?: boolean
  closureAcceptsAnyDayDelivery?: boolean
  /** Cierre de ruta: cuenta lo que pasó hasta que la guía sale en otra ruta (no solo el día de la ruta). */
  closureUntilNextDispatch?: boolean
  /** Cierre de ruta en pantalla completa con pre-cierre obligatorio y comprobación guía por guía (hoy Cabo San Lucas). */
  routeClosureWithPreClosure?: boolean
  /** Salida a ruta con la pantalla nueva (escáner primero, confirmación y avance por pasos). */
  dispatchScreenV2?: boolean
  /** Ingresos del cierre: fecha = evento FedEx real (entrega/DEX), aunque sea de otro día (hoy Loreto). */
  closureIncomeAtFedexEventTime?: boolean
  /** Cobros: sumar el segundo abordo (secondAbordAmount) al costo de cargas F2/31.5 normales. */
  chargeSecondAbord?: boolean
  /** Cobros: solo la primera carga del día genera cobro; las demás del mismo día se registran en $0. */
  chargeOnlyFirstOfDay?: boolean
}

export type Zone = {
  id: string
  name: string
  description?: string
  createdById?: string
  createdBy?: { name: string }
  createdAt?: string | Date
}

export type Collection = {
  id?: string
  trackingNumber: string
  subsidiaryId: string
  status?: string | null
  createdAt?: Date
  isPickUp: boolean
}

export type RouteIncome = {
  id: string
  subsidiaryId: string
  date: string
  ok: number
  ba: number
  ne: number
  collections: number
  total: number
  totalIncome: string
}

export type ExpenseCategory = {
  id: string
  name: string
  description?: string
}

export type Expense = {
  id?: string
  subsidiaryId: string
  category?: ExpenseCategory
  categoryId?: string
  date: string | Date
  amount: number
  description?: string
  paymentMethod?: string
  responsible?: string
  notes?: string
  vehicleId?: string | null
  receiptUrl?: string
  frequency?: "Único" | "Diario" | "Semanal" | "Mensual" | "Anual"
  periodStart?: string
  periodEnd?: string
}

export type GroupExpese = {
  date: string
  total: number
  items: Expense[]
}

export type FinancialSummary = {
  incomes: RouteIncome[],
  expenses: GroupExpese[],
  finantial: {
    income: number
    expenses: number
    balance: number
    period: string
  }
}

export type Permission = {
  id: string
  name: string
  description?: string
  code: string
}

export type Role = {
  id: string
  name: string
  description?: string
  isDefault: boolean
  permissions?: Permission[]
}

export type KpiData = {
  total: number;
  entregados: number;
  enRuta: number;
  inventario: number;
  noEntregadosPercent: number;
  promedioEntrega: number;
}

export type NewIncome = {
  date: string;
  fedex: {
    pod: number;
    dex07: number; // Especificado
    dex08: number; // Especificado
    total: number;
    totalIncome: string;
  };
  dhl: {
    ba: number;
    ne: number;
    total: number;
    totalIncome: string;
  };
  transfers?: {
    tyco: number;
    aeropuerto: number;
    especial: number;
    total: number;
    totalIncome: string;
  };
  collections: number;
  cargas: number;
  /** Monto contable de recolecciones / cargas del día (backend nuevo). */
  collectionsIncome?: string;
  cargasIncome?: string;
  /** "Otro" capturado a mano en el Consolidador sin guía. */
  otros?: { total: number; totalIncome: string };
  total: number;
  totalIncome: string;
  /** Correcciones del Consolidador del día (ya sumadas en sus columnas y en totalIncome). */
  corrections?: { count: number; totalIncome: string };
  /** Operaciones que sí cobraron. */
  billed?: BilledOps;
  /** Registradas que no cobran según las reglas de la sucursal. */
  notBilled?: number;
  lastWeekValue?: number; // Para la comparación en la tabla
  items: IncomeItem[];
};

export type BilledOps = {
  fedexPod: number;
  fedexDex07: number;
  fedexDex08: number;
  dhlBa: number;
  dhlNe: number;
  collections: number;
  cargas: number;
  transfers: number;
  otros: number;
  total: number;
};

export type IncomeCorrection = {
  kind: "agregado" | "editado";
  by: string | null;
  reason: string | null;
  at: string | null;
};

export type IncomeItem = {
  type: string;
  trackingNumber: string;
  shipmentType: string;
  status: string;
  date: string;
  cost: number;
  /** Parte del costo de la carga que corresponde al 2º a bordo (derivado, informativo). */
  secondAbord?: number;
  commitDateTime?: string;
  /** ¿Suma al total según las reglas de la sucursal? */
  countable?: boolean;
  /** Corrección hecha en el Consolidador; null si es automático. */
  correction?: IncomeCorrection | null;
};

// Interfaz para la respuesta global del backend
export interface IncomesResponse {
  current: NewIncome[];
  lastWeekTotal: number;
  chartData: {
    name: string;
    actual: number;
    pasada: number;
  }[];
}

export type UserRole = 'admin' | 'user' | 'auxiliar' | 'superamin' | 'bodega' | 'subadmin';

export enum OutboundTypeEnum {
  DISPATCH = 'dispatch',
  TRANSFER = 'transfer'
}

export enum UserRoleEnum {
  USER = 'user',
  ADMIN = 'admin',
  AUXILIAR = 'auxiliar',
  BODEGA = 'bodega',
  SUPERADMIN = 'superadmin',
  SUBADMIN = 'subadmin'
}

export type User = {
  id?: string
  email: string
  name?: string
  lastName?: string
  role: UserRole
  subsidiary?: Subsidiary
  subsidiaryId?: string
  subsidiaryName?: string
  /** Sucursales adicionales (más allá de la main) asignadas por un superadmin. */
  additionalSubsidiaries?: Subsidiary[]
  /** IDs planos de sucursales permitidas (main + adicionales) para scoping. */
  subsidiaryIds?: string[]
  avatar?: string
  active: boolean
  /** Permisos efectivos (codes RBAC). Ahora se obtienen vía GET /auth/profile. */
  permissions?: string[]
}

export type AuthState = {
  user: User | null
  isLoading: boolean
}

export type StatusHistory = {
  id?: string
  status: "recoleccion" | "en_ruta" | "entregado" | "no_entregado" | "desconocido"
  exceptionCode: string
  timestamp: string
  notes?: string
}

export type Shipment = {
  id: string
  trackingNumber: string
  recipientName: string
  recipientAddress: string
  recipientCity: string
  recipientZip: string
  commitDateTime: string
  recipientPhone: string
  status: "recoleccion" | "en_ruta" | "entregado" | "no_entregado" | "desconocido"
  payment?: {
    type: string
    amount: number
    status: "paid" | "pending" | "failed"
  } | null
  priority?: "alta" | "media" | "baja"
  statusHistory?: Array<StatusHistory>
  createdAt?: string
  shipmentType?: "fedex" | "dhl"
  subsidiary?: Subsidiary
  charge?: Charge
  isChargePackage?: boolean
  receivedByName?: string,
  daysInRoute?: number;
  isHighValue?: boolean
  /** Cuándo nos dieron el paquete (primera vez) y de dónde sale el dato (ver lib/expiry-origin). */
  receivedAt?: string | null
  receivedSource?: string | null
  /** Solo en el detalle de inventario: vencimiento a la fecha del inventario. */
  expiryOrigin?: import("./expiry-origin").ExpiryOrigin
}

export type AddShipmentDto = {
  trackingNumber: string
  recipientName: string
  recipientAddress: string
  recipientCity: string
  recipientZip: string
  commitDate: string
  commitTime: string
  recipientPhone: string
  status?: "recoleccion" | "en_ruta" | "entregado" | "no_entregado" | "desconocido"
  payment?: string
  priority?: "alta" | "media" | "baja"
  consNumber?: string
  isPartOfCharge?: boolean
  isHighValue?: boolean
  shipmentType?: "fedex" | "dhl"
  /** Alta manual: paquete normal o carga (F2 → charge_shipment). */
  kind?: "shipment" | "charge"
  /** DHL: ID de pieza (JD…) opcional. */
  dhlUniqueId?: string
  exceptionCode?: string
  subsidiary?: {
    id: string
    name?: string
  }
}

export type Driver = {
  id: string
  name: string
  licenseNumber: string
  phoneNumber: string
  subsidiary: Subsidiary
  status: StatusEnum
}

export enum PackageDispatchStatus {
  PENDING = 'pendiente',
  IN_PROGRESS = 'en_progreso',
  COMPLETED = 'Completada',
  CANCELLED = 'cancelada'
}

export type Route = {
  id: string
  name: string
  code?: string
  status: StatusEnum
  startTime: string
  subsidiary: Subsidiary
  estimatedArrival: string
}

export interface ChargeShipment {
    id: string;
    trackingNumber: string;
    status: string;
    commitDateTime: string;
    recipientName: string;
    chargeId?: string;
    statusHistory?: Array<StatusHistory>
    receivedAt?: string | null;
    receivedSource?: string | null;
    expiryOrigin?: import("./expiry-origin").ExpiryOrigin;
}

export interface Charge {
    id: string;
    chargeDate: string;
    numberOfPackages: number;
    subsidiaryId: string;
    subsidiary: {
        id: string;
        name: string;
    };
    isChargeComplete: boolean;
    createdAt: string;
    shipments: ChargeShipment[];
}

export interface Consolidated {
  id: string;
  date: string;
  // Ajustado para coincidir con los strings que manejas en el queryBuilder ('ordinario', 'aereo')
  type: "ordinario" | "aereo" | "Carga" | string; 
  numberOfPackages: number;
  subsidiaryId: string;
  subsidiary: {
    id: string;
    name: string;
  };
  shipmentCounts?: {
    total: number;
    countNormal: number;    // Normales (tabla shipment)
    countF2: number;        // Carga / F2 / 31.5 (tabla charge_shipment)
    countHighValue: number; // Alto Valor: subconjunto de Normales
    countCobros: number;    // Cobros: # de paquetes con pago (payment); shipment o charge/F2
    montoCobros: number;    // Cobros: monto total $ (SUM payment.amount)
    totalCargas: number;    // TOTAL CARGA = Normales + F2
    en_ruta: number;
    en_bodega: number;      // Nuevo: Paquetes en sucursal
    entregado: number;      // POD
    dex03: number;          // Dirección incorrecta
    dex07: number;          // Rechazado
    dex08: number;          // Cliente no disponible
    ocurre: number;         // Ocurre (es_ocurre)
    totalDex: number;
    podPlusDexs: number;    // POD + DEX07 + DEX03 + DEX08 + Ocurre
    guiasPendientesDeMov: number; // guías aún sin movimiento
    otros: number;          // ya movidas fuera de POD/DEX/Ocurre
    otrosBreakdown?: Record<string, number>;
    totalDevueltos: number;
    pendiente: number;
    porcEfectividad: number;
    porcEfectividadEntrega: number;
    porcRendimientoIntentos: number;
    other: number;
  };
  // Nota: isConsolidatedComplete es el nombre que usamos en el DTO del backend
  isConsolidatedComplete: boolean;
  // estatusCuadre: 'cerrado' cuando no quedan guías pendientes de movimiento, si no 'abierto'.
  estatusCuadre?: 'cerrado' | 'abierto';
  status?: string;
  code?: string;
  consNumber: string;
  carrier: 'fedex' | 'dhl' | string;
  efficiency: number;
  shipments: any[]; // O el tipo Shipment[] que tengas definido
  pendingShipments?: any[]; // O el tipo Shipment[] que tengas definido
}

export interface SubsidiaryMetrics {
  subsidiaryId: string;
  subsidiaryName: string;
  /** Geolocalización (desde la BD) para el mapa del dashboard. */
  state?: string;
  latitude?: number | null;
  longitude?: number | null;
  totalPackages: number;
  deliveredPackages: number;
  undeliveredPackages: number;
  undeliveredDetails: {
    total: number;
    byExceptionCode: {
      code07: number;
      code08: number;
      code03: number;
      unknown: number;
    };
  };
  /** En proceso: guías que aún se mueven (en ruta + en bodega + pendiente). */
  inProcessPackages: number;
  /** Residual para cuadrar contra el total declarado (devueltos, ocurre, faltante, etc.). */
  otherPackages: number;
  totalCharges: number;
  consolidations: {
    ordinary: number;
    air: number;
    total: number;
  };
  averageRevenuePerPackage: number;
  totalRevenue: number;
  totalExpenses: number;
  averageEfficiency: number;
  totalProfit: number;
}

export enum ShipmentType {
  FEDEX = 'fedex',
  DHL = 'dhl'
}

export enum ShipmentStatusType {
  RECOLECCION = 'recoleccion',
  RECIBIDO_EN_BODEGA = 'recibido_en_bodega',
  PENDIENTE = 'pendiente',
  EN_RUTA = 'en_ruta', //
  EN_TRANSITO = 'en_transito', // SALIDA A RUTA
  ENTREGADO = 'entregado',
  NO_ENTREGADO = 'no_entregado', //PUEDE QUE SE ELIMINE
  DESCONOCIDO = 'desconocido',
  RECHAZADO = 'rechazado', // DEX07
  DEVUELTO_A_FEDEX = 'devuelto_a_fedex', // DEVOLUCION A FEDEX
  ES_OCURRE = 'es_ocurre', //HP - 015A
  EN_BODEGA = 'en_bodega', // DESEMBARQUE - 67
  RETORNO_ABANDONO_FEDEX = 'retorno_abandono_fedex', //STAT14
  ESTACION_FEDEX = 'estacion_fedex', //STAT41
  LLEGADO_DESPUES = 'llegado_despues',//STAT31
  DIRECCION_INCORRECTA = 'direccion_incorrecta', //DEX03
  CLIENTE_NO_DISPONIBLE = 'cliente_no_disponible', //DEX08
  CAMBIO_FECHA_SOLICITADO = 'cambio_fecha_solicitado', //DEX17
  ACARGO_DE_FEDEX = 'acargo_de_fedex', // OD
  ENTREGADO_POR_FEDEX = 'entregado_por_fedex',
  DEMORA_EN_ENTREGA = 'demora_en_entrega', // DEX84 o STAT84
  EMPRESA_CERRADA = 'empresa_cerrada', 
}

export enum Priority {
  ALTA = 'alta',
  MEDIA = 'media',
  BAJA = 'baja',
}

export interface TrackingValidationModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export interface DuplicateInfo {
  trackingNumber: string
  count: number
  positions: number[]
  source: "finanzas" | "sistema" | "both"
}

export interface ValidationResults {
  onlyInFinanzas: string[]
  onlyInSistema: string[]
  common: string[]
  duplicatesFinanzas: DuplicateInfo[]
  duplicatesSistema: DuplicateInfo[]
  crossDuplicates: DuplicateInfo[]
}

export interface TrackingDetail {
  trackingNumber: string
  recipientName?: string
  recipientAddress?: string
  recipientPhone?: string
  status?: string
  commitDate?: string
  shipmentType?: string
  statusHistory: Array<any>
  error?: string
  source: "finanzas" | "sistema" | "both"
}

export interface ValidationSummary {
  totalFinanzas: number
  totalSistema: number
  uniqueFinanzas: number
  uniqueSistema: number
  duplicatesInFinanzas: number
  duplicatesInSistema: number
  crossDuplicates: number
  onlyInFinanzas: number
  onlyInSistema: number
  common: number
  validationIssues: number
}

interface FedexReport {
  pod: number;
  dex07: number;
  dex08: number;
  total: number;
  totalIncome: string;
}

export interface Devolution {
  id: string
  trackingNumber: string
  createdAt: string
  status: string
  reason: string
  sucursalId: string
}

/**
 * Fila de devolución tal como la maneja el formulario unificado y la tarjeta (DevolutionCard):
 * lo que `checkDevolutionInfo` arma desde `validateDevolution` + el motivo/fecha editables. Es un
 * tipo distinto de `Devolution` (el que consumen el PDF/Excel) para no mezclar responsabilidades.
 */
/** Un registro de la guía (uno por consolidado) para elegir cuál se devuelve. */
export type DevolutionRecordOption = {
  kind: "shipment" | "charge"
  id: string
  createdAt: string
  status: string
  consNumber: string | null
  /** yyyy-MM-dd del consolidado. */
  consDate: string | null
  subsidiaryName: string | null
  lastRoute: { folio: string | null; routeDate: string | null; closed: boolean } | null
  entregadoIncome: { id: string; cost: number } | null
  /** Va hoy en una salida a ruta que no se ha cerrado. */
  inOpenRoute: boolean
}

export type DevolutionRow = {
  /** Registros de la guía (si hay más de uno, la persona elige). */
  records?: DevolutionRecordOption[]
  /** `kind:id` del registro elegido. */
  selectedRecordKey?: string | null
  id: string
  trackingNumber: string
  status: string
  subsidiaryName: string
  hasIncome: boolean
  /** Ingreso `entregado` vigente; si viene, al devolver se anula (confirmación). */
  entregadoIncome?: { id: string; cost: number } | null
  isCharge?: boolean
  wasDispatched?: boolean
  date: string
  reason: string
  lastStatus: { type: string | null; exceptionCode: string | null; notes?: string | null } | null
}

export type ReturnValidaton = {
  id: string;
  trackingNumber: string;
  status: string;
  recipientName: string;
  recipientAddress: string;
  recipientPhone: string;
  recipientZip: string;
  subsidiaryId: string;    // Nuevo campo
  subsidiaryName: string;  // Existente
  hasIncome: boolean;
  /** Ingreso `entregado` vigente de la guía; si viene, al devolverla se anulará (confirmación). */
  entregadoIncome?: { id: string; cost: number } | null;
  isCharge: boolean;
  /** ¿La guía salió alguna vez a ruta (package_dispatch)? Si es false y no hay ingreso, es
   *  porque nunca salió a ruta — no una falla. Undefined en cargas. */
  wasDispatched?: boolean;
  lastStatus: {
    type: string | null;
    exceptionCode: string | null;
    notes: string | null;
  } | null;
}


/************** CAMBIARAN son para Rutas a Salidas */
export interface Repartidor {
  id: string
  name: string
  employeeId: string
  isActive: boolean
}

export interface Ruta {
  id: string
  name: string
  description: string
  zone: string
  isActive: boolean
}

export interface Unidad {
  id: string
  name: string
  plateNumber: string
  type: "VAN" | "TRUCK" | "MOTORCYCLE"
  capacity: number
  isActive: boolean
  isAvailable: boolean
}

export interface PackageDispatch {
  id: string
  trackingNumber: string
  status: PackageDispatchStatus
  routes: Route[]
  drivers: Driver[]
  vehicle: Vehicles
  shipments: Shipment[]
  chargeShipments: ChargeShipment[]
  estimatedArrival: string
  startTime: string
  subsidiary: Subsidiary
  /** 'YYYY-MM-DD' — día operativo de la ruta (fecha real; createdAt es cuándo se capturó). */
  routeDate?: string | null
  /** Orden con el que se armó la salida (null = salida vieja: config de la sucursal). */
  sortMode?: DispatchSortMode | null
  createdAt?: string
  kms: string
}

export interface PackageDispatchResponse {
  id: string
  trackingNumber: string
  status: PackageDispatchStatus
  driverName: string;
  totalPackages: number;
  vehicle: Vehicles
  /** 'YYYY-MM-DD' — día operativo de la ruta. */
  routeDate?: string | null
  /** Ruta 31.5 (solo cargas; los "No VAN" no generan ingreso). */
  is315?: boolean
  createdAt?: string
  // Trazabilidad de envío de correo (denormalizado para pintar el botón/tooltip).
  emailStatus?: EmailStatus
  emailLastSentAt?: string | null
  emailLastError?: string | null
}

/** Estado del envío de correo asociado a una entidad. */
export enum EmailStatus {
  NOT_SENT = 'not_sent',
  SENT = 'sent',
  ERROR = 'error',
}

/** Un renglón de la bitácora de envíos de correo. */
export interface EmailLog {
  id: string
  module: string
  emailType: string
  entityId: string
  referenceTracking?: string | null
  subsidiaryId?: string | null
  subsidiaryName?: string | null
  to: string
  cc?: string | null
  subject: string
  status: EmailStatus
  error?: string | null
  messageId?: string | null
  rejected?: string | null
  isResend: boolean
  triggeredById?: string | null
  triggeredByName?: string | null
  attachmentsMeta?: { filename: string; size: number }[] | null
  createdAt: string
}

/** Etiqueta legible del tipo/origen de correo. */
export const EMAIL_TYPE_LABELS: Record<string, string> = {
  route_dispatch: "Salida a ruta",
  route_closure: "Cierre de ruta",
  unloading: "Desembarque",
  inventory: "Inventario",
  devolutions: "Devoluciones",
  dex03_report: "Reporte DEX03",
  high_priority_shipments: "Envíos prioritarios",
  unknown: "Desconocido",
}

export interface DispatchFormData {
  drivers: Driver[]
  routes: Route[]
  vehicle: Vehicles
  shipments: string[]
  subsidiary: Subsidiary
  kms?: string
  routeDate?: string   // 'YYYY-MM-DD' — fecha operativa de la ruta (default hoy)
  is315?: boolean      // ruta 31.5: los No VAN no generan ingreso
  sortMode?: DispatchSortMode // orden usado en pantalla/PDF/Excel (se guarda para reenvíos)
}

/** Orden de la salida a ruta: paquetería+CP, CP+dirección o escaneo. */
export type DispatchSortMode = "carrier_cp" | "cp" | "city" | "scan"

/*** Administration */
export enum VehicleStatus {
  ACTIVE = 'activo',
  INACTIVE = 'inactivo',
  MAINTENANCE = 'mantenimiento',
  OUT_OF_SERVICE = 'fuera de servicio',
}

export enum StatusEnum {
  ACTIVE = 'activo',
  INACTIVE = 'inactivo',
}

export enum VehicleTypeEnum {
  VAN = 'van',
  CAMIONETA = 'camioneta',
  RABON = 'rabon',
  "3/4" = '3/4',
  URBAN = 'urban',
  CAJA_LARGA = 'caja larga'
}

export interface Vehicles {
  id?: string
  plateNumber: string
  plateNumber2: string
  model: string
  brand: string
  policyNumber: string
  policyExpirationDate: string
  code: string
  capacity: number;
  type: VehicleTypeEnum;
  name: string;
  status: VehicleStatus
  subsidiary?: Subsidiary
  kms?: number;
  lastMaintenance?: string
  nextMaintenance?: string
}

export enum PaymentTypeEnum {
  FTC = "FTC",
  COD = "COD",
  ROD = "ROD"
}

export interface PackageInfoForUnloading {
  id?: string,
  trackingNumber: string,
  /** DHL: ID de pieza (JD…); identidad única de la pieza. */
  dhlUniqueId?: string,
  commitDateTime?: string,
  consNumber?: string,
  consolidated?: Consolidated,
  isHighValue?: boolean,
  priority: Priority,
  recipientAddress?: string,
  recipientCity?: string,
  recipientName?: string,
  recipientPhone?: string,
  recipientZip?: string,
  shipmentType?: string,
  subsidiary?: Subsidiary,
  isCharge?: boolean,
  charge?: Charge,
  isValid: boolean,
  reason?: string,
  isPendingValidation?: boolean,
  /** Escaneado sin conexión o cuya validación falló: se revalida al reconectar. */
  isOffline?: boolean,
  payment?: {
    amount: string
    type: PaymentTypeEnum
  }
}


export interface PackageInfo {
  id?: string,
  trackingNumber: string,
  commitDateTime?: string,
  consNumber?: string,
  consolidated?: Consolidated,
  isHighValue?: boolean,
  priority: Priority,
  recipientAddress?: string,
  recipientCity?: string,
  recipientName?: string,
  recipientPhone?: string,
  recipientZip?: string,
  shipmentType?: string,
  subsidiary?: Subsidiary,
  isCharge?: boolean,
  charge?: Charge,
  isValid: boolean,
  reason?: string,
  isPendingValidation?: boolean,
  /** Validado sin conexión: pendiente de revalidar cuando vuelva internet. */
  isOffline?: boolean,
  /** Cuándo llegó a su estatus actual (fecha de entrega o de DEX en el Excel de inventario). */
  currentStatusAt?: string | null,
  /** Cuándo nos lo dieron y vencimiento a la fecha del inventario (ver lib/expiry-origin). */
  receivedAt?: string | null,
  receivedSource?: string | null,
  expiryOrigin?: import("./expiry-origin").ExpiryOrigin,
  createdAt?: Date | string,
  payment?: {
    amount: string
    type: PaymentTypeEnum
  }
  lastHistory?: StatusHistory
  status?: ShipmentStatusType
  exceptionCode?: string
  statusHistory?: StatusHistory[]
  dhlUniqueId?: string
  /** La guía ya se re-escaneó en OTRA salida a ruta (su FK `routeId` apunta a otro
   *  despacho). En el cierre se muestra con badge informativo y NO bloquea. */
  movedToAnotherRoute?: boolean
  /** Folio de la salida a ruta a la que se movió la guía (para el badge). */
  currentDispatchTrackingNumber?: string | null
  /** Ciudad para agrupar (memoria de CP por sucursal; respaldo: ciudad de la guía). */
  zoneCity?: string | null
}

export interface SearchShipmentDto {
  trackingNumber: string
  commitDateTime: string
  payment: {
    type: string
    amount: number
  }
  recipient: {
        name: string;
        address: string;
        phoneNumber: string;
        zipCode: string;
        city?: string
  }
  prority: Priority
  status: string
  subsidiary: string
  unloading: {
    id: string
    trackingNumber: string
  }
  route?:
    | {
        id: string
        trackingNumber: string
        driver: {
          name: string
        }
      }
    | null
}

export interface Unloading {
  id: string;
  trackingNumber: string;
  vehicle?: Vehicles;
  subsidiary?: Subsidiary;
  shipments?: Shipment[];
  chargeShipments?: ChargeShipment[];
  missingTrackings: string[];
  unScannedTrackings: string[];
  date: string;
  createdAt: string;
  /** "Hecho por" (el detalle solo trae id y nombre). */
  createdBy?: { id: string; name: string } | null;
}

export interface UnloadingResponse {
  id: string;
  trackingNumber: string;
  vehicle?: Vehicles;
  subsidiary?: Subsidiary;
  shipments?: number;
  chargeShipments?: number;
  missingTrackings: string[];
  unScannedTrackings: string[];
  date: string;
  createdAt: string;
}

export interface UnloadingFormData {
  id?: string;
  // El backend solo lee el id (y el nombre como dato informativo).
  vehicle?: Pick<Vehicles, 'id'> & Partial<Pick<Vehicles, 'name'>>;
  // El backend solo lee id/name de la sucursal.
  subsidiary?: Pick<Subsidiary, 'id'> & Partial<Pick<Subsidiary, 'name'>>;
  shipments?: string[];
  missingTrackings: string[];
  unScannedTrackings: string[];
  date: string;
  /** Folio único de la captura: evita duplicar el desembarque si se manda dos veces. */
  clientRequestId?: string;
}

/** Respuesta al guardar: el desembarque + lo que el servidor saltó. */
export type UnloadingSaveResult = Unloading & {
  /** true si ese folio de captura ya se había guardado (no se creó otro). */
  duplicate?: boolean;
  /** Guías que ya estaban entregadas/devueltas: no cambiaron de estatus. */
  skippedFinal?: { trackingNumber: string; reason: string }[];
};

export interface ShortShipment {
  id?: string;
  trackingNumber: string;
  dhlUniqueId?: string;
  recipientName?: string;
  recipientAddress?: string;
  recipientPhone?: string;
  recipientZip?: string;
}

export interface ConsolidatedDetails {
  id: string;
  type: string;
  typeCode: string;
  numberOfPackages: number;
  consNumber?: string;
  added: ShortShipment[];
  notFound: ShortShipment[];
  icon: any;
  color: string;
}

export interface Consolidateds {
  airConsolidated: ConsolidatedDetails[],
  groundConsolidated: ConsolidatedDetails[],
  f2Consolidated: ConsolidatedDetails[]
}

export interface ValidTrackingAndConsolidateds {
  validatedShipments: PackageInfo[],
  consolidateds: Consolidateds
}

export interface RouteClosure {
  id?: string;
  closeDate: string;
  returnedPackages: Shipment[];
  podPackages: Shipment[];
  subsidiary: Subsidiary;
  createdBy: User;
  packageDispatch: { id: string };
  actualKms: string;
  collections: string[];
  noVanPackages: string[];
  /** Cierre con pre-cierre: estatus corregidos a mano contra lo que entregó el chofer. */
  manualStatusChanges?: ManualStatusChangeInput[];
  /** Cierre con pre-cierre: cuándo se generó el PDF de pre-cierre (ISO). */
  preClosureGeneratedAt?: string | null;
}

/** Opciones FedEx del selector "Según el chofer" (espejo de pmy-api manual-status.util). */
export type ManualOption = "ENTREGADO" | "DEX03" | "DEX07" | "DEX08" | "DEX12" | "OCURRE";

export interface ManualStatusChangeInput {
  id: string;
  isCharge: boolean;
  trackingNumber: string;
  /** Estatus del sistema cuando se abrió la pantalla (el back rechaza si cambió). */
  previousStatus: string;
  option: ManualOption;
  /** Estatus del día de la ruta; si difiere del vivo, el cambio queda solo como registro del cierre. */
  closureStatus?: string;
}

/** GET /route-closure/:id/pre-closure-context */
export interface PreClosurePackageContext {
  id: string;
  isCharge: boolean;
  trackingNumber: string;
  hasDeliveredIncome: boolean;
  noMovement: boolean;
  dueToday: boolean;
  ldState: "delivered" | "closed" | "ld" | "possible_ld" | "active";
}

export interface PreClosureContext {
  routeDay: string;
  is315: boolean;
  packages: PreClosurePackageContext[];
}

export interface ValidatedPackagesForClousere {
  validatedPackages: PackageInfo[],
  podPackages: PackageInfo[]
}

/** Resultado de validar una guía "No VAN" en el cierre (una por trackingNumber). */
export interface NoVanPackageDetail {
  trackingNumber: string;
  isValid: boolean;
  status: string;
  isCharge: boolean;
  reason?: string | null;
}

export interface PackageInfoForInventory {
  trackingNumber: string;
  isValid: boolean;
  reason?: string; // en caso de inválido
  priority?: "alta" | "media" | "baja";
  recipientName?: string;
  recipientPhone?: string;
  recipientAddress?: string;
  // Si quieres seguir manejando símbolos igual que desembarque:
  isCharge?: boolean; // Carga/F2/31.5
  isHighValue?: boolean; // Alto valor
  payment?: {
    type: string;
    amount: number;
  };
}
/** Guía escaneada que no entró al inventario, con su motivo. */
export interface InventoryRejectedTracking {
  trackingNumber: string;
  reason: string;
  /** formato | no_encontrada | otra_sucursal */
  kind: string;
}

export interface InventoryRequest {
  id?: string;
  trackingNumber?: string;
  inventoryDate?: string;
  subsidiary?: {
    id: string;
    name: string;
  };

  shipments: string[],
  chargeShipments: string[],
  type?: InventoryType;
  rejectedTrackings?: InventoryRejectedTracking[];
}

export interface Inventory {
  id: string;
  trackingNumber: string;
  inventoryDate: string;
  subsidiary?: {
    id: string;
    name: string;
  };

  shipments: Shipment[];
  chargeShipments: ChargeShipment[];
  type: InventoryType
  /** Solo en el detalle. */
  rejectedTrackings?: InventoryRejectedTracking[] | null;
  /** Solo en el listado (conteos). */
  totalPackages?: number;
  rejectedCount?: number;
  /** Solo en el listado: quién lo hizo y si coincidió por guía (búsqueda). */
  createdByName?: string | null;
  matchedByTracking?: boolean;
  /** Solo en el listado: "Contra el anterior" del mismo día (null = no hubo anterior). */
  compareSummary?: import("./inventory-compare").InventoryCompareSummary | null;
  /** Solo en el listado: vencimiento de sus paquetes a la fecha del inventario. */
  expirySummary?: import("./expiry-origin").ExpirySummary | null;
  /** Lo que hizo el inventario con los estatus (solo al guardarlo). */
  statusSummary?: import("./inventory-bodega").InventoryStatusSummary | null;
  /** Inventarios viejos (nunca se guardaron en BD); se conservan por compatibilidad. */
  missingTrackings?: string[];
  unScannedTrackings?: string[];
}


export type InventoryReport = {
  id: string; // id o tracking del reporte (ej. unloadingTrackingNumber)
  createdAt: string; // fecha/hora del reporte en UTC

  subsidiary: {
    id: string;
    name: string;
  };
  packages: InventoryPackage[];

  missingTrackings: string[];
  unScannedTrackings: string[];
};

export type InventoryPackage = {
  trackingNumber: string;
  recipientName: string;
  recipientAddress: string;
  recipientPhone?: string;

  commitDateTime: string; // fecha/hora de compromiso
  isCharge: boolean;      // [C]
  isHighValue: boolean;   // [H]
  payment?: {
    type: string;
    amount: number;
  };
};

export interface MonitoringInfo {
  shipmentData: {
    id: string
    trackingNumber: string
    ubication: string
    warehouse?: string
    destination: string
    shipmentStatus: string
    payment: {
      type: string
      amount: number
    } | null,
    recipientName: string
    recipientAddress: string
    recipientPhone: string
    recipientZip: string
    shipmentType: ShipmentType
    commitDateTime: string
    daysInWarehouse: number
    dexCode: string
  }
  packageDispatch?: {
    driver: string
    vehicle: {
      plateNumber: string
    }
  }
}

export interface UnloadingValidationTrackings {
  trackingNumber: string;
  isAlreadyValidated: boolean;
  isValid?: boolean;
  isCharge?: boolean;
  consolidatedId?: string;
  recipientName?: string;
  recipientAddress?: string;
  recipientPhone?: string;
  recipientZip?: string;
  priority?: string;
  isHighValue?: boolean;
  payment?: any;
  commitDateTime?: string;
}

export interface DhlImportData {
  file: File;           // Obligatorio: El archivo Excel físicamente.
  subsidiaryId: string; // Obligatorio: El ID de la sucursal que seleccionó en el Select.
  consDate?: string;    // Opcional (?): La fecha que eligió (si eligió alguna).
  consNumber?: string;  // Opcional (?): El número de consolidado manual (si escribió alguno).
}

export interface ScannedShipment {
  /** Discriminante para la unión ScannedShipment | ValidationError (en éxito no viene; queda undefined). */
  isValid?: true
  id: string
  trackingNumber: string
  shipmentType: ShipmentType
  recipientName?: string
  recipientAddress?: string
  recipientPhone?: string
  recipientZip: string
  subsidiary: Subsidiary
  commitDateTime: Date
  isHighValue: boolean
  priority: Priority
  status: string
  // Props de UI restauradas
  isCharge: boolean
  hasPayment: boolean
  paymentAmount?: number
  dhlUniqueId?: string
  /** Piezas (remesas) ya registradas para esta guía maestra. */
  existingPieces?: string[]
  /** Aviso si el estado del paquete no es apropiado para la operación. */
  statusWarning?: string
}


export interface Transfer {
  id: string;
  
  // Origen
  originId?: string;
  origin?: Subsidiary; // Relación completa
  otherOrigin?: string; // Origen externo (sin originId); el ingreso va al destino
  
  // Destino
  destinationId?: string;
  destination?: Subsidiary; // Relación completa
  otherDestination?: string; // Cuando seleccionan "Otro"
  
  // Detalles del traslado
  amount: number; // Monto base (0 en traslados viejos). El cobro real vive en totalAmount.
  extraAmount?: number;
  secondAbord?: boolean;
  secondAboardAmount?: number;
  totalAmount?: number; // Monto total cobrado (base + extra + segundo abordaje).
  transferType: 'tyco' | 'aeropuerto' | 'sucursal' | 'otro' | string; // Valores reales del catálogo (minúscula).
  otherTransferType?: string; // Descripción cuando el tipo es "Otro"

  // Estado y metadatos
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' | string;
  transferDate?: string; // Fecha en que se realizó el traslado (ISO). Distinta de createdAt (captura).
  createdAt: string; // NestJS mandará la fecha como un string ISO (ej: "2026-05-02T10:00:00.000Z")
  
  // Relaciones adicionales (opcionales dependiendo de si las pides en el backend)
  drivers?: Driver[];
  vehicle?: Unidad;
  createdBy?: User;
  createdById?: string;
}

// 2. Interfaz para crear el Traslado (Para el Formulario / POST)
export interface CreateTransferPayload {
  originId?: string;
  otherOrigin?: string;
  destinationId?: string;
  otherDestination?: string;
  transferType: string;
  otherTransferType?: string;
  amount?: number; // Asegúrate de enviarlo, aunque sea 0 por defecto si no lo pides en el form
  vehicleId?: string;
  driverIds?: string[];
}

// --- Desembarque: validación en tiempo real (uno por uno) ---

export interface ConsolidatedInitItem {
  id: string;
  type: string;
  typeCode: string;
  numberOfPackages: number;
  consNumber?: string;
  color: string;
  expected: {
    trackingNumber: string;
    dhlUniqueId?: string;
    recipientName?: string;
    recipientAddress?: string;
    recipientPhone?: string;
    recipientZip?: string;
  }[];
}

export interface UnloadingSessionInit {
  airConsolidated: ConsolidatedInitItem[];
  groundConsolidated: ConsolidatedInitItem[];
  f2Consolidated: ConsolidatedInitItem[];
}

export interface ValidatedUnloadingOne {
  id?: string;
  trackingNumber: string;
  dhlUniqueId?: string;
  isValid: boolean;
  isCharge: boolean;
  reason?: string;
  consolidatedId?: string;
  recipientName?: string;
  recipientAddress?: string;
  recipientPhone?: string;
  recipientZip?: string;
  recipientCity?: string;
  /** fedex | dhl: la captura agrupa y filtra por paquetería. */
  shipmentType?: string;
  priority?: string;
  isHighValue?: boolean;
  payment?: { type: string; amount: number };
  commitDateTime?: string;
  /** Motivo si ya está entregada/devuelta: cuenta en el desembarque pero no cambia de estatus. */
  alreadyFinal?: string;
}

// Día festivo adicional (global) que complementa la lista fija del Art. 74 LFT
// para el sobreprecio de cargas en domingo/festivo.
export interface Holiday {
  id: string;
  name: string;
  date: string; // 'YYYY-MM-DD'
  recurring: boolean; // true = cada año (mes-día); false = fecha exacta
  createdById?: string | null;
  createdAt?: string;
}

export interface CreateHolidayPayload {
  name: string;
  date: string; // 'YYYY-MM-DD'
  recurring?: boolean;
}