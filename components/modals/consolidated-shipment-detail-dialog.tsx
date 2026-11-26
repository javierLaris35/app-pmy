"use client"

import { useState, useEffect } from "react";
import { Eye } from "lucide-react";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "../ui/dialog";
import { Shipment, Consolidated } from "@/lib/types";
import { LoaderWithOverlay } from "../loader";
import { getShipmentsByConsolidatedId } from "@/lib/services/consolidated";
import ConsolidatedDetails from "../operaciones/consolidated/consolidated-details";

interface Props {
  consolidated: Consolidated;
  date: string;
}

/**
 * Detalle de un consolidado. El diálogo solo carga los envíos y delega la vista a
 * ConsolidatedDetails, con el mismo formato que el detalle de inventario y desembarque.
 */
export function ConsolidatedDetailDialog({ consolidated, date }: Props) {
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  const loadShipments = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await getShipmentsByConsolidatedId(consolidated.id);
      setShipments(data);
    } catch (err) {
      console.error("Error loading shipments:", err);
      setError("Error al cargar los envíos");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadShipments();
    } else {
      setShipments([]);
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, consolidated.id]);

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Ver detalles">
          <Eye className="h-4 w-4 text-muted-foreground" />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-6xl max-h-[95vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="sr-only">Detalle de consolidado</DialogTitle>
        </DialogHeader>

        {isLoading ? (
          <div className="flex min-h-[200px] items-center justify-center">
            <LoaderWithOverlay overlay text="Cargando envíos..." />
          </div>
        ) : error ? (
          <div className="flex min-h-[200px] flex-col items-center justify-center gap-2 text-red-500">
            <p className="font-medium">{error}</p>
            <Button variant="outline" onClick={loadShipments}>
              Reintentar
            </Button>
          </div>
        ) : (
          <ConsolidatedDetails
            consolidated={consolidated}
            shipments={shipments}
            date={date}
            onClose={() => setIsOpen(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
