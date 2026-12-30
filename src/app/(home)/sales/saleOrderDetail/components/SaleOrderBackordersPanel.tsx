"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import notify from "devextreme/ui/notify";
import {
    Button,
    confirmDialog,
    GenericDataGrid,
    IGenericDataGridColumn,
    SelectBox,
} from "@repo/devextreme";
import { IFBackorder, IFSaleOrderLine } from "@repo/api-contracts/erp";
import { backordersService } from "@repo/erp-services/priceLists/backorders.service";
import { parseSaleOrderError } from "@repo/erp-services/errors/saleOrders.errors";
import { useAuth } from "@/contexts/AuthContext";
import {
    BACKORDER_STATES,
    getBackorderStateLabel,
    isBackorderEditable,
} from "@/app/lib/constants/saleOrder.constants";
import BackorderFormModal from "./BackorderFormModal";

interface SaleOrderBackordersPanelProps {
    saleOrderId: string;
    lines: IFSaleOrderLine[];
    canModify: boolean;
    /** Incrementar desde el padre para forzar recarga (p. ej. alta desde líneas). */
    reloadToken?: number;
}

const STATE_FILTER_OPTIONS = [{ id: "", name: "Todos los estados" }, ...BACKORDER_STATES];

const ORIGIN_LABELS: Record<string, string> = {
    manual: "Manual",
    prep: "Preparación",
    partial: "Parcial",
};

/** Listado, alta, edición y cancelación de backorders del pedido. */
export default function SaleOrderBackordersPanel({
    saleOrderId,
    lines,
    canModify,
    reloadToken = 0,
}: SaleOrderBackordersPanelProps) {
    const { token, currentCompany } = useAuth();
    const [items, setItems] = useState<IFBackorder[]>([]);
    const [loading, setLoading] = useState(false);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [stateFilter, setStateFilter] = useState<string>("");
    const [formOpen, setFormOpen] = useState(false);
    const [formMode, setFormMode] = useState<"create" | "edit">("create");
    const [selected, setSelected] = useState<IFBackorder | null>(null);

    const lineNameById = useMemo(() => {
        const map: Record<string, string> = {};
        for (const line of lines) {
            map[line.id] = line.itemSku
                ? `${line.name || "Línea"} (${line.itemSku})`
                : line.name || line.id;
        }
        return map;
    }, [lines]);

    const loadBackorders = useCallback(async () => {
        if (!token || !saleOrderId) return;
        setLoading(true);
        setLoadError(null);
        try {
            const res = await backordersService.getBySaleOrder(
                saleOrderId,
                { state: stateFilter || undefined },
                token,
                currentCompany?.id
            );
            setItems(Array.isArray(res?.items) ? res.items : []);
        } catch (error) {
            setItems([]);
            const message = parseSaleOrderError(
                error,
                "No se pudieron cargar los backorders"
            ).message;
            setLoadError(message);
            notify(message, "error", 4000);
        } finally {
            setLoading(false);
        }
    }, [token, saleOrderId, stateFilter, currentCompany?.id]);

    useEffect(() => {
        void loadBackorders();
    }, [loadBackorders, reloadToken]);

    const handleCancel = useCallback(
        async (row: IFBackorder) => {
            if (!token || !isBackorderEditable(row.state)) return;
            const accepted = await confirmDialog({
                title: "Cancelar pendiente",
                message: "¿Cerrar este faltante? No revierte preparaciones ya generadas.",
                confirmText: "Cancelar pendiente",
                cancelText: "Volver",
            });
            if (!accepted) return;
            try {
                await backordersService.cancel(row.id, {}, token, currentCompany?.id);
                notify("Backorder cancelado", "success", 2500);
                await loadBackorders();
            } catch (error) {
                notify(
                    parseSaleOrderError(error, "No se pudo cancelar el faltante").message,
                    "error",
                    4500
                );
            }
        },
        [token, currentCompany?.id, loadBackorders]
    );

    const actions = useMemo(
        () => [
            {
                icon: "edit",
                hint: "Editar fecha y notas",
                onClick: (row: IFBackorder) => {
                    setSelected(row);
                    setFormMode("edit");
                    setFormOpen(true);
                },
                visible: (row: IFBackorder) => canModify && isBackorderEditable(row.state),
            },
            {
                icon: "trash",
                hint: "Cancelar pendiente",
                onClick: (row: IFBackorder) => void handleCancel(row),
                visible: (row: IFBackorder) => canModify && isBackorderEditable(row.state),
            },
        ],
        [canModify, handleCancel]
    );

    const columns: IGenericDataGridColumn[] = useMemo(
        () => [
            { dataField: "id", caption: "ID", visible: false },
            {
                dataField: "saleOrderLineId",
                caption: "Línea",
                calculateDisplayValue: (row: IFBackorder) =>
                    row
                        ? lineNameById[row.saleOrderLineId] || row.saleOrderLineId
                        : "",
            },
            {
                dataField: "qtyBackordered",
                caption: "Cant. pedida",
                dataType: "number",
                width: 110,
            },
            {
                dataField: "qtyFulfilled",
                caption: "Cumplida",
                dataType: "number",
                width: 100,
            },
            {
                dataField: "qtyOpen",
                caption: "Abierta",
                dataType: "number",
                width: 100,
            },
            {
                dataField: "promiseDate",
                caption: "Fecha promesa",
                dataType: "date",
                width: 130,
                customizeText: (cell) =>
                    cell.value
                        ? new Date(cell.value).toLocaleDateString("es-AR")
                        : "—",
            },
            {
                dataField: "state",
                caption: "Estado",
                width: 120,
                calculateDisplayValue: (row: IFBackorder) =>
                    row ? getBackorderStateLabel(row.state) : "",
                lookup: {
                    dataSource: BACKORDER_STATES,
                    valueExpr: "id",
                    displayExpr: "name",
                },
            },
            {
                dataField: "origin",
                caption: "Origen",
                width: 110,
                calculateDisplayValue: (row: IFBackorder) =>
                    row ? ORIGIN_LABELS[row.origin] || row.origin : "",
            },
            {
                dataField: "notes",
                caption: "Notas",
                customizeText: (cell) => cell.value || "—",
            },
        ],
        [lineNameById]
    );

    return (
        <div className="w-full h-full min-h-0 flex flex-col gap-3 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
                <p className="text-xs text-main/60">
                    Faltantes y re-promesas del pedido. La alta manual fusiona con un pendiente
                    abierto de la misma línea.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                    <SelectBox
                        dataSource={STATE_FILTER_OPTIONS}
                        valueExpr="id"
                        displayExpr="name"
                        value={stateFilter}
                        onValueChanged={(e) => {
                            if (!e.event) return;
                            setStateFilter(e.value ?? "");
                        }}
                        searchEnabled={false}
                        width={180}
                    />
                    {canModify && lines.length > 0 && (
                        <Button
                            text="Registrar pendiente"
                            type="default"
                            stylingMode="contained"
                            onClick={() => {
                                setSelected(null);
                                setFormMode("create");
                                setFormOpen(true);
                            }}
                            className="!bg-focus-300 !text-variant"
                        />
                    )}
                </div>
            </div>

            <div className="w-full flex-1 min-h-0">
                <GenericDataGrid
                    gridId={`saleorder-${saleOrderId}-backorders`}
                    keyExpr="id"
                    dataSource={items}
                    remoteOperations={false}
                    columns={columns}
                    actions={canModify ? actions : undefined}
                    allowColumnReordering={true}
                    allowColumnResizing={true}
                    showBorders={true}
                    rowAlternationEnabled={true}
                    hoverStateEnabled={true}
                    paging={{ enabled: true, pageSize: 20, pageSizes: [10, 20, 50] }}
                    sorting={{ mode: "multiple" }}
                    filterRow={false}
                    headerFilter={false}
                    searchPanel={{ visible: false }}
                    noDataText={
                        loading
                            ? "Cargando faltantes..."
                            : loadError
                              ? "No se pudieron cargar los faltantes. Usá Actualizar para reintentar."
                              : "El pedido no tiene faltantes"
                    }
                    selection={{ mode: "none" }}
                    height="100%"
                    onToolbarPreparing={(e) => {
                        e.toolbarOptions.items.unshift({
                            location: "after",
                            widget: "dxButton",
                            options: {
                                icon: "refresh",
                                hint: "Actualizar",
                                disabled: loading,
                                onClick: () => void loadBackorders(),
                            },
                        });
                    }}
                />
            </div>

            {formOpen && (
                <BackorderFormModal
                    isOpen={formOpen}
                    mode={formMode}
                    lines={lines}
                    backorder={selected}
                    onClose={() => setFormOpen(false)}
                    onHidden={() => setSelected(null)}
                    onSuccess={() => void loadBackorders()}
                />
            )}
        </div>
    );
}
