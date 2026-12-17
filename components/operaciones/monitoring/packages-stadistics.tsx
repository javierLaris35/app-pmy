"use client"

import * as React from "react"
import { DollarSign, XCircle, Download } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { DataTable } from "@/components/data-table/data-table"
import { ColumnDef } from "@tanstack/react-table"
import { MonitoringInfo } from "./monitoring-types"
import { Badge } from "@/components/ui/badge"
import { getStatusBadge } from "@/utils/shipment-status.utils"
import { formatMexicanPhoneNumber, getLabelShipmentStatus } from "@/lib/utils"
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import { hmoDateTime } from "./monitoring-dates"


// Helper para obtener los estilos y texto de eficiencia
export const getEfficiencyStatus = (eficiencia: number) => {
  if (eficiencia >= 90) {
    return {
      text: "Excelente",
      textColor: "text-green-700",
      bgColor: "bg-green-50",
      borderColor: "border-green-200",
      badgeClasses: "bg-green-50 text-green-700 border-green-200",
      valueColor: "text-green-600",
    }
  }
  if (eficiencia >= 70) {
    return {
      text: "Bueno",
      textColor: "text-yellow-700",
      bgColor: "bg-yellow-50",
      borderColor: "border-yellow-200",
      badgeClasses: "bg-yellow-50 text-yellow-700 border-yellow-200",
      valueColor: "text-yellow-600",
    }
  }
  if (eficiencia >= 50) {
    return {
      text: "Regular",
      textColor: "text-orange-700",
      bgColor: "bg-orange-50",
      borderColor: "border-orange-200",
      badgeClasses: "bg-orange-50 text-orange-700 border-orange-200",
      valueColor: "text-orange-600",
    }
  }
  return {
    text: "Bajo",
    textColor: "text-red-700",
    bgColor: "bg-red-50",
    borderColor: "border-red-200",
    badgeClasses: "bg-red-50 text-red-700 border-red-200",
    valueColor: "text-red-600",
  }
}

// Fecha y hora en Hermosillo (antes se restaba el desfase dos veces).
const formatearFechaHoraHermosillo = (fecha: string): string => hmoDateTime(fecha)

/**
 * Exporta datos a Excel con formato profesional, filtros y auto-ajuste.
 * @param data - Arreglo de objetos con los datos
 * @param filename - Nombre del archivo (sin extensión)
 * @param sheetName - Nombre de la pestaña
 */
export const exportToExcel = async (data: any[], filename: string, sheetName: string) => {
  if (!data || data.length === 0) return;

  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet(sheetName);

  // 1. Configurar Headers Dinámicos
  const columnKeys = Object.keys(data[0]);
  worksheet.columns = columnKeys.map(key => ({
    header: key.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').toUpperCase(),
    key: key,
  }));

  // 2. Agregar Datos
  worksheet.addRows(data);

  // 3. APLICAR FILTRADO AUTOMÁTICO
  // Esto activa las "flechitas" de filtro en cada columna
  worksheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: columnKeys.length },
  };

  // 4. Estilos de Encabezado (Fila 1)
  const headerRow = worksheet.getRow(1);
  headerRow.height = 25;

  headerRow.eachCell((cell) => {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF2C3E50' } // Gris oscuro profesional (Slate)
    };
    cell.font = {
      bold: true,
      color: { argb: 'FFFFFF' },
      size: 11
    };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = {
      top: { style: 'thin' },
      left: { style: 'thin' },
      bottom: { style: 'thin' },
      right: { style: 'thin' }
    };
  });

  // 5. Estilos del Cuerpo y Formatos Especiales
  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return; // Saltamos encabezado

    row.eachCell((cell, colNumber) => {
      const headerText = String(worksheet.getColumn(colNumber).header ?? '').toLowerCase();
      
      // Alineación centrada por defecto para todo
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      
      // Bordes sutiles para las filas
      cell.border = {
        bottom: { style: 'thin', color: { argb: 'F2F2F2' } }
      };

      // Detección automática de columnas monetarias
      const isMonetary = ['monto', 'cobro', 'precio', 'total', 'costo', 'income', 'value'].some(word => 
        headerText.includes(word)
      );

      if (isMonetary && typeof cell.value === 'number') {
        cell.numFmt = '"$"#,##0.00';
        cell.alignment = { vertical: 'middle', horizontal: 'right' }; // Dinero a la derecha
      }

      // Estilo para números de guía (para que no se corten o conviertan a científica)
      if (headerText.includes('tracking') || headerText.includes('guia')) {
        cell.numFmt = '@'; // Formato de texto
      }
    });
  });

  // 6. Auto-ajuste de Columnas (Inteligente)
  worksheet.columns.forEach(column => {
    let maxColumnLength = 0;
    column.eachCell!({ includeEmpty: true }, (cell) => {
      const cellValue = cell.value ? cell.value.toString() : '';
      maxColumnLength = Math.max(maxColumnLength, cellValue.length);
    });
    column.width = maxColumnLength < 15 ? 15 : maxColumnLength + 5;
  });

  // 7. Congelar la fila superior (Freeze Pane)
  // Útil para que al hacer scroll hacia abajo, el filtro siga visible
  worksheet.views = [
    { state: 'frozen', xSplit: 0, ySplit: 1 }
  ];

  // 8. Generar y Descargar
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  saveAs(blob, `${filename}.xlsx`);
};

// Columnas para la tabla de paquetes no entregados
const undeliveredPackagesColumns: ColumnDef<MonitoringInfo>[] = [
  {
    accessorKey: "trackingNumber",
    header: "Tracking",
    cell: ({ row }) => (
      <span className="font-medium">{row.original.shipmentData.trackingNumber}</span>
    ),
  },
  {
    accessorKey: "recipientName",
    header: "Destinatario",
    cell: ({ row }) => row.original.shipmentData.recipientName,
  },
  {
    accessorKey: "recipientAddress",
    header: "Dirección",
    cell: ({ row }) => (
      <span className="text-sm text-muted-foreground">
        {row.original.shipmentData.recipientAddress}
      </span>
    ),
  },
  {
    accessorKey: "recipientPhone",
    header: "Teléfono",
    cell: ({ row }) => formatMexicanPhoneNumber(row.original.shipmentData.recipientPhone) || "-",
  },
  {
    accessorKey: "shipmentType",
    header: "Tipo",
    cell: ({ row }) => (
      <span className="uppercase text-xs font-medium">
        {row.original.shipmentData.shipmentType || "-"}
      </span>
    ),
  },
  {
    accessorKey: "daysInRoute",
    header: "Días en Ruta",
    cell: ({ row }) => (
      <span className={`font-medium ${
        Number(row.original.shipmentData.daysInWareHouse || 0) > 3 ? 'text-red-600' : 'text-yellow-600'
      }`}>
        {row.original.shipmentData.daysInWareHouse || 0} días
      </span>
    ),
  },
  {
    accessorKey: "dexCode",
    header: "DEX",
    cell: ({ row }) => (
      <span className="uppercase text-xs font-medium">
        {row.original.shipmentData.dexCode || "-"}
      </span>
    ),
  },
]

// Columnas para la tabla de cobros a liquidar
const paymentsToSettleColumns: ColumnDef<MonitoringInfo>[] = [
  {
    id: "trackingNumber",
    accessorFn: (row) => row.shipmentData.trackingNumber,
    header: "Tracking Number",
    cell: ({ row }) => (
      <span className="font-medium">{row.original.shipmentData.trackingNumber}</span>
    ),
  },
  {
    id: "name",
    accessorFn: (row) => row.shipmentData.recipientName,
    header: "Destinatario",
    cell: ({ row }) => (
      <span className="text-sm">{row.original.shipmentData.recipientName || "-"}</span>
    ),
  },
  {
    id: "address",
    accessorFn: (row) => row.shipmentData.recipientAddress,
    header: "Dirección",
    cell: ({ row }) => (
      <span className="text-sm">{row.original.shipmentData.recipientAddress || "-"}</span>
    ),
  },
  {
    id: "zip",
    accessorFn: (row) => row.shipmentData.recipientZip,
    header: "CP",
    cell: ({ row }) => (
      <span className="text-sm">{row.original.shipmentData.recipientZip || "-"}</span>
    ),
  },
  {
    id: "destination",
    accessorFn: (row) => row.shipmentData.destination,
    header: "Destino",
    cell: ({ row }) => row.original.shipmentData.destination || "-",
  },
  {
    id: "driver",
    accessorFn: (row) => row.packageDispatch?.driver,
    header: "Chofer",
    cell: ({ row }) => {
      const pkg = row.original
      if (pkg.packageDispatch?.driver && pkg.packageDispatch?.vehicle) {
        return (
          <div className="text-sm">
            <p className="font-medium">{pkg.packageDispatch.driver}</p>
            <p className="text-xs text-muted-foreground">{pkg.packageDispatch.vehicle.plateNumber}</p>
          </div>
        )
      }
      return <span className="text-sm text-muted-foreground">-</span>
    },
  },
  {
    id: "status",
    accessorFn: (row) => row.shipmentData.shipmentStatus,
    header: "Estado",
    cell: ({ row }) => {
      const status = row.getValue("status") as string
      if (!status) return <span className="text-sm text-muted-foreground">-</span>

      const statusInfo = getStatusBadge(status)
      const StatusIcon = statusInfo.icon
      return (
        <Badge variant={statusInfo.variant} className={`whitespace-nowrap ${statusInfo.color}`}>
          <StatusIcon className="mr-1 h-3 w-3" />
          {statusInfo.label}
        </Badge>
      )
    },
  },
  {
    id: "payment",
    header: "Pago",
    cell: ({ row }) => {
      const pkg = row.original
      if (pkg.shipmentData.payment) {
        return (
          <Badge className="bg-blue-500 text-white whitespace-nowrap">
            {pkg.shipmentData.payment.type}: ${pkg.shipmentData.payment.amount.toFixed(2)}
          </Badge>
        )
      }
      return <span className="text-sm text-muted-foreground">-</span>
    },
  },
]

// Componente del modal de paquetes no entregados
export function UndeliveredPackagesDialog({ isOpen, onClose, packages, count }: {
  isOpen: boolean
  onClose: () => void
  packages: MonitoringInfo[]
  count: number
}) {
  

  // Función para exportar paquetes no entregados
  const handleExportUndelivered = () => {
    const dataForExport = packages.map(pkg => ({
      'No. Guia': pkg.shipmentData.trackingNumber,
      'Destinatario': pkg.shipmentData.recipientName,
      'Dirección': pkg.shipmentData.recipientAddress,
      'Teléfono': pkg.shipmentData.recipientPhone || '',
      'Ciudad': pkg.shipmentData.destination || '',
      'Código Postal': pkg.shipmentData.recipientZip || '',
      'Tipo Envío': pkg.shipmentData.shipmentType || '',
      'Días en Bodega': pkg.shipmentData.daysInWareHouse || 0,
      'Fecha Compromiso': pkg.shipmentData.commitDateTime ? formatearFechaHoraHermosillo(pkg.shipmentData.commitDateTime) : ''
    }))
    

    const today = new Date().toISOString().split('T')[0]
    exportToExcel(dataForExport, `paquetes_no_entregados_${today}`, 'Paquetes No Entregados')
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-6xl flex flex-col">
        <DialogHeader className="pb-4 flex-shrink-0">
          <div className="flex items-center justify-between">
            <DialogTitle className="flex items-center gap-2">
              <XCircle className="h-5 w-5 text-red-600" />
              Paquetes No Entregados ({count})
            </DialogTitle>
            <Button 
              onClick={handleExportUndelivered} 
              disabled={packages.length === 0}
              className="flex items-center gap-2"
            >
              <Download className="h-4 w-4" />
              Exportar a Excel
            </Button>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-hidden">
            <DataTable
                columns={undeliveredPackagesColumns}
                data={packages}
                searchKey="trackingNumber"
              />
          </div>
      </DialogContent>
    </Dialog>
  )
}

// Componente del modal de todos los cobros
export function AllPaymentsDialog({ isOpen, onClose, packages, totalAmount }: {
  isOpen: boolean
  onClose: () => void
  packages: MonitoringInfo[]
  totalAmount: number
}) {
  // Función para exportar todos los cobros
  const handleExportAllPayments = () => {
    const dataForExport = packages.map(pkg => ({
      'No. Guia': pkg.shipmentData.trackingNumber,
      'Destinatario': pkg.shipmentData.recipientName || '',
      'Dirección': pkg.shipmentData.recipientAddress || '',
      'CP': pkg.shipmentData.recipientZip || '',
      'Destino': pkg.shipmentData.destination,
      'Chofer/Vehículo': `${pkg.packageDispatch?.driver} - ${pkg.packageDispatch?.vehicle?.plateNumber}` || '',
      'Estado': getLabelShipmentStatus(pkg.shipmentData.shipmentStatus),
      'Cobro': `${pkg.shipmentData.payment?.type} $${pkg.shipmentData.payment?.amount.toFixed(2)}` || 0,
    }))

    const today = new Date().toISOString().split('T')[0]
    exportToExcel(dataForExport, `todos_los_cobros_${today}`, 'Todos los Cobros')
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-6xl flex flex-col">
        <DialogHeader className="pb-4 flex-shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <DollarSign className="h-5 w-5 text-blue-600" />
              <DialogTitle>Todos los Cobros ({packages.length})</DialogTitle>
            </div>
            <div className="flex items-center gap-4">
              <div className="text-2xl font-bold text-blue-600">
                Total: ${totalAmount.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <Button 
                onClick={handleExportAllPayments} 
                disabled={packages.length === 0}
                className="flex items-center gap-2"
              >
                <Download className="h-4 w-4" />
                Exportar
              </Button>
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-hidden">
            <DataTable
              columns={paymentsToSettleColumns}
              data={packages}
              searchKey="trackingNumber"
            />
        </div>
      </DialogContent>
    </Dialog>
  )
}

// Componente del modal de cobros a liquidar
export function PaymentsToSettleDialog({ isOpen, onClose, packages, totalAmount }: {
  isOpen: boolean
  onClose: () => void
  packages: MonitoringInfo[]
  totalAmount: number
}) {
  // Función para exportar cobros a liquidar
  const handleExportPaymentsToSettle = () => {
    const dataForExport = packages.map(pkg => ({
      'No. Guia': pkg.shipmentData.trackingNumber,
      'Destinatario': pkg.shipmentData.recipientName || '',
      'Dirección': pkg.shipmentData.recipientAddress || '',
      'CP': pkg.shipmentData.recipientZip || '',
      'Destino': pkg.shipmentData.destination,
      'Chofer/Vehículo': `${pkg.packageDispatch?.driver} - ${pkg.packageDispatch?.vehicle?.plateNumber}` || '',
      'Estado': getLabelShipmentStatus(pkg.shipmentData.shipmentStatus),
      'Cobro': `${pkg.shipmentData.payment?.type} $${pkg.shipmentData.payment?.amount.toFixed(2)}` || 0,
    }))

    const today = new Date().toISOString().split('T')[0]
    exportToExcel(dataForExport, `cobros_a_liquidar_${today}`, 'Cobros a Liquidar')
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-6xl flex flex-col">
        <DialogHeader className="pb-4 flex-shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <DollarSign className="h-5 w-5 text-green-600" />
              <DialogTitle>Cobros a Liquidar a FedEx ({packages.length})</DialogTitle>
            </div>
            <div className="flex items-center gap-4">
              <div className="text-2xl font-bold text-green-600">
                Total: ${totalAmount.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <Button 
                onClick={handleExportPaymentsToSettle} 
                disabled={packages.length === 0}
                className="flex items-center gap-2"
              >
                <Download className="h-4 w-4" />
                Exportar
              </Button>
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-hidden">
            <DataTable
              columns={paymentsToSettleColumns}
              data={packages}
              searchKey="trackingNumber"
            />
        </div>
      </DialogContent>
    </Dialog>
  )
}
