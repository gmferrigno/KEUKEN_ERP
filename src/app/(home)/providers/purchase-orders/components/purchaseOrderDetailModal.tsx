"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Popup, Position, ToolbarItem } from "devextreme-react/popup";
import { NumberBox } from "devextreme-react/number-box";
import { TextArea } from "devextreme-react/text-area";
import { Button, SelectBox } from "@repo/devextreme";
import {
    GenericCardSkeleton,
    GenericSectionCard,
    GenericTabs,
    type ITabItem,
} from "@repo/custom-components";
import notify from "devextreme/ui/notify";
import { useAuth } from "@/contexts/AuthContext";
import { ApiError } from "@repo/erp-api-client";
import { IFPurchaseOrderAdjustmentWrite } from "@repo/api-contracts/erp";
import { purchaseOrdersService } from "@repo/erp-services/procurement/purchaseOrders.service";
import {
    asNumber,
    asString,
    CANCELABLE_STATES,
    CONFIRMABLE_STATES,
    DONEABLE_STATES,
    extractLines,
    formatDate,
    formatMoney,
    getOrderId,
    getOrderState,
    isEditableState,
    normalizeAdjustments,
    normalizeOrder,
    pickField,
    stateLabel,
} from "../lib/poFields";
import ReasonPromptModal from "./reasonPromptModal";
import PoLineReceiptsPanel from "./poLineReceiptsPanel";

const ADJUSTMENT_MODES = [
    { value: "valuation", label: "Valuación" },
    { value: "landed_cost", label: "Costo de aterrizaje" },
    { value: "discount", label: "Descuento" },
    { value: "other", label: "Otro" },
];

interface Props {
    isOpen: boolean;
    orderId: string | null;
    refreshNonce?: number;
    canModify?: boolean;
    onClose: () => void;
    onHidden?: () => void;
    onChanged: () => void;
    onEdit: (order: Record<string, unknown>) => void;
}

const mapError = (error: unknown, fallback: string) => {
    if (error instanceof ApiError && error.message) return error.message;
    if (error instanceof Error && error.message) return error.message;
    return fallback;
};

const emptyAdj = (): IFPurchaseOrderAdjustmentWrite & { id?: string } => ({
    amount: "",
    adjustmentMode: "valuation",
    itemId: null,
    note: null,
});

export default function PurchaseOrderDetailModal({
    isOpen,
    orderId,
    refreshNonce = 0,
    canModify = false,
    onClose,
    onHidden,
    onChanged,
    onEdit,
}: Props) {
    const { token, currentCompany } = useAuth();
    const [loading, setLoading] = useState(false);
    const [busy, setBusy] = useState<string | null>(null);
    const [order, setOrder] = useState<Record<string, unknown> | null>(null);
    const [adjustments, setAdjustments] = useState<Record<string, unknown>[]>([]);
    const [adjDraft, setAdjDraft] = useState(emptyAdj());
    const [editingAdjId, setEditingAdjId] = useState<string | null>(null);
    const [cancelOpen, setCancelOpen] = useState(false);
    const [closeLine, setCloseLine] = useState<Record<string, unknown> | null>(null);
    const [receiptsLine, setReceiptsLine] = useState<Record<string, unknown> | null>(
        null
    );

    const loadDetail = useCallback(async () => {
        if (!token || !currentCompany?.id || !orderId) return;
        setLoading(true);
        try {
            const [detailRaw, adjRaw] = await Promise.all([
                purchaseOrdersService.getById(orderId, token, currentCompany.id),
                purchaseOrdersService.getAdjustments(orderId, token, currentCompany.id),
            ]);
            setOrder(normalizeOrder(detailRaw));
            setAdjustments(normalizeAdjustments(adjRaw));
        } catch (error) {
            notify(mapError(error, "Error al cargar el detalle"), "error", 3500);
            setOrder(null);
            setAdjustments([]);
        } finally {
            setLoading(false);
        }
    }, [token, currentCompany?.id, orderId]);

    useEffect(() => {
        if (!isOpen || !orderId) return;
        setAdjDraft(emptyAdj());
        setEditingAdjId(null);
        setReceiptsLine(null);
        void loadDetail();
    }, [isOpen, orderId, refreshNonce, loadDetail]);

    const state = getOrderState(order);
    const canEdit = canModify && isEditableState(state);
    const canConfirm = canModify && CONFIRMABLE_STATES.has(state);
    const canDone = canModify && DONEABLE_STATES.has(state);
    const canCancel = canModify && CANCELABLE_STATES.has(state);
    const lines = useMemo(() => extractLines(order), [order]);
    const currencyCode = asString(
        pickField(order, "currency_code", "currencyCode", "currency_iso", "currencyIso"),
        "ARS"
    );

    const runAction = async (
        key: string,
        action: () => Promise<void>,
        successMessage: string
    ) => {
        if (!token || !currentCompany?.id || !orderId || busy) return;
        setBusy(key);
        try {
            await action();
            notify(successMessage, "success", 2500);
            onChanged();
            await loadDetail();
        } catch (error) {
            notify(mapError(error, "No se pudo completar la acción"), "error", 4000);
        } finally {
            setBusy(null);
        }
    };

    const handleConfirm = () =>
        void runAction(
            "confirm",
            async () => {
                await purchaseOrdersService.confirm(orderId!, token!, currentCompany!.id);
            },
            "Orden confirmada"
        );

    const handleDone = () =>
        void runAction(
            "done",
            async () => {
                await purchaseOrdersService.done(orderId!, token!, currentCompany!.id);
            },
            "Orden cerrada"
        );

    const handleCancel = (reason: string) => {
        setCancelOpen(false);
        void runAction(
            "cancel",
            async () => {
                await purchaseOrdersService.cancel(
                    orderId!,
                    { reason },
                    token!,
                    currentCompany!.id
                );
            },
            "Orden cancelada"
        );
    };

    const handleCloseRemaining = (reason: string) => {
        const lineId = asString(pickField(closeLine, "id", "line_id", "lineId"), "");
        setCloseLine(null);
        if (!lineId) return;
        void runAction(
            "close-line",
            async () => {
                await purchaseOrdersService.closeRemainingLine(
                    orderId!,
                    lineId,
                    { reason },
                    token!,
                    currentCompany!.id
                );
            },
            "Resto de línea cerrado"
        );
    };

    const handleDelete = () => {
        if (!canEdit) {
            notify("Solo se puede eliminar en borrador o enviada", "warning", 3000);
            return;
        }
        void runAction(
            "delete",
            async () => {
                await purchaseOrdersService.delete(orderId!, token!, currentCompany!.id);
                onClose();
            },
            "Orden eliminada"
        );
    };

    const handleSaveAdjustment = async () => {
        if (!token || !currentCompany?.id || !orderId) return;
        if (!canEdit) {
            notify("Los ajustes solo se editan en borrador o enviada", "warning", 3000);
            return;
        }
        const amount = asNumber(adjDraft.amount);
        if (amount == null) {
            notify("Ingresá un monto válido", "warning", 2500);
            return;
        }
        setBusy("adj");
        try {
            const payload: IFPurchaseOrderAdjustmentWrite = {
                amount,
                adjustmentMode: adjDraft.adjustmentMode || "valuation",
                itemId: adjDraft.itemId || null,
                productCategoryId: adjDraft.productCategoryId || null,
                accountId: adjDraft.accountId || null,
                note: adjDraft.note || null,
            };
            if (editingAdjId) {
                await purchaseOrdersService.updateAdjustment(
                    orderId,
                    editingAdjId,
                    payload,
                    token,
                    currentCompany.id
                );
                notify("Ajuste actualizado", "success", 2500);
            } else {
                await purchaseOrdersService.createAdjustment(
                    orderId,
                    payload,
                    token,
                    currentCompany.id
                );
                notify("Ajuste creado", "success", 2500);
            }
            setAdjDraft(emptyAdj());
            setEditingAdjId(null);
            onChanged();
            const adjRaw = await purchaseOrdersService.getAdjustments(
                orderId,
                token,
                currentCompany.id
            );
            setAdjustments(normalizeAdjustments(adjRaw));
        } catch (error) {
            notify(mapError(error, "No se pudo guardar el ajuste"), "error", 4000);
        } finally {
            setBusy(null);
        }
    };

    const handleDeleteAdjustment = async (adjId: string) => {
        if (!token || !currentCompany?.id || !orderId || !canEdit) return;
        setBusy(`del-adj-${adjId}`);
        try {
            await purchaseOrdersService.deleteAdjustment(
                orderId,
                adjId,
                token,
                currentCompany.id
            );
            notify("Ajuste eliminado", "success", 2500);
            onChanged();
            const adjRaw = await purchaseOrdersService.getAdjustments(
                orderId,
                token,
                currentCompany.id
            );
            setAdjustments(normalizeAdjustments(adjRaw));
        } catch (error) {
            notify(mapError(error, "No se pudo eliminar el ajuste"), "error", 4000);
        } finally {
            setBusy(null);
        }
    };

    const startEditAdj = (row: Record<string, unknown>) => {
        const id = asString(pickField(row, "id"), "");
        if (!id) return;
        setEditingAdjId(id);
        setAdjDraft({
            amount: asNumber(pickField(row, "amount")) ?? "",
            adjustmentMode: asString(
                pickField(row, "adjustment_mode", "adjustmentMode"),
                "valuation"
            ),
            itemId: asString(pickField(row, "item_id", "itemId"), "") || null,
            productCategoryId:
                asString(pickField(row, "product_category_id", "productCategoryId"), "") ||
                null,
            accountId: asString(pickField(row, "account_id", "accountId"), "") || null,
            note: asString(pickField(row, "note"), "") || null,
        });
    };

    const summaryTab = (
        <div className="flex flex-col gap-3">
            {loading || !order ? (
                <GenericCardSkeleton title="Cabecera" rows={3} />
            ) : (
                <GenericSectionCard
                    title="Cabecera"
                    className="!border-variant/20"
                    bodyClassName="grid grid-cols-2 gap-3 !border-variant/20"
                >
                    <div>
                        <span className="text-main/60 text-xs">Estado</span>
                        <div className="font-semibold">{stateLabel(state)}</div>
                    </div>
                    <div>
                        <span className="text-main/60 text-xs">Nombre</span>
                        <div className="font-semibold">
                            {asString(pickField(order, "name"), getOrderId(order))}
                        </div>
                    </div>
                    <div>
                        <span className="text-main/60 text-xs">Proveedor</span>
                        <div className="font-semibold">
                            {asString(
                                pickField(
                                    order,
                                    "supplier_name",
                                    "supplierName",
                                    "supplier_id",
                                    "supplierId"
                                )
                            )}
                        </div>
                    </div>
                    <div>
                        <span className="text-main/60 text-xs">Moneda</span>
                        <div className="font-semibold">
                            {asString(
                                pickField(
                                    order,
                                    "currency_code",
                                    "currencyCode",
                                    "currency_id",
                                    "currencyId"
                                )
                            )}
                        </div>
                    </div>
                    <div>
                        <span className="text-main/60 text-xs">Depósito</span>
                        <div className="font-semibold">
                            {asString(
                                pickField(
                                    order,
                                    "warehouse_name",
                                    "warehouseName",
                                    "warehouse_id",
                                    "warehouseId"
                                )
                            )}
                        </div>
                    </div>
                    <div>
                        <span className="text-main/60 text-xs">Fecha</span>
                        <div className="font-semibold">
                            {formatDate(pickField(order, "date_order", "dateOrder"))}
                        </div>
                    </div>
                    <div className="col-span-2">
                        <span className="text-main/60 text-xs">Ref. proveedor</span>
                        <div className="font-semibold">
                            {asString(
                                pickField(order, "supplier_order_ref", "supplierOrderRef")
                            )}
                        </div>
                    </div>
                </GenericSectionCard>
            )}

            <div className="flex flex-wrap gap-2">
                {canConfirm && (
                    <Button
                        text={busy === "confirm" ? "Confirmando…" : "Confirmar"}
                        type="default"
                        stylingMode="contained"
                        disabled={!!busy}
                        onClick={handleConfirm}
                        className="!bg-focus-300 !text-variant !rounded-dx"
                    />
                )}
                {canDone && (
                    <Button
                        text={busy === "done" ? "Cerrando…" : "Cerrar (done)"}
                        type="success"
                        stylingMode="contained"
                        disabled={!!busy}
                        onClick={handleDone}
                    />
                )}
                {canCancel && (
                    <Button
                        text="Cancelar OC"
                        type="danger"
                        stylingMode="outlined"
                        disabled={!!busy}
                        onClick={() => setCancelOpen(true)}
                    />
                )}
                {canEdit && order && (
                    <Button
                        text="Editar"
                        stylingMode="outlined"
                        disabled={!!busy}
                        onClick={() => onEdit(order)}
                    />
                )}
                {canEdit && (
                    <Button
                        text="Eliminar"
                        type="danger"
                        stylingMode="text"
                        disabled={!!busy}
                        onClick={handleDelete}
                    />
                )}
            </div>
            <p className="text-xs text-main/55">
                Ciclo: borrador → confirmada (purchase) → cerrada (done). Edición y baja solo
                en borrador/enviada.
            </p>
        </div>
    );

    const receiptsLineId = asString(
        pickField(receiptsLine, "id", "line_id", "lineId"),
        ""
    );
    const receiptsLineLabel = asString(
        pickField(
            receiptsLine,
            "item_name",
            "itemName",
            "name",
            "item_sku",
            "itemSku"
        ),
        ""
    );

    const linesTab = (
        <div className="flex flex-col gap-2">
            {loading ? (
                <GenericCardSkeleton title="Líneas" rows={4} />
            ) : lines.length === 0 ? (
                <p className="text-sm text-main/60 p-2">Sin líneas</p>
            ) : (
                <div className="max-h-80 overflow-auto border border-main/10 rounded-dx">
                    {lines.map((line, idx) => {
                        const lineId = asString(pickField(line, "id"), String(idx));
                        const isReceiptsOpen = receiptsLineId === lineId;
                        return (
                            <div
                                key={lineId}
                                className="flex flex-col gap-1.5 px-3 py-2 border-b border-main/5 last:border-0"
                            >
                                <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <div className="text-sm text-main font-medium truncate">
                                            {asString(
                                                pickField(
                                                    line,
                                                    "item_name",
                                                    "itemName",
                                                    "name",
                                                    "item_sku",
                                                    "itemSku",
                                                    "item_id",
                                                    "itemId"
                                                )
                                            )}
                                        </div>
                                        <div className="text-xs text-main/60">
                                            qty{" "}
                                            {asString(
                                                pickField(
                                                    line,
                                                    "product_uom_qty",
                                                    "productUomQty",
                                                    "qty"
                                                ),
                                                "0"
                                            )}{" "}
                                            · precio{" "}
                                            {formatMoney(
                                                pickField(line, "price_unit", "priceUnit"),
                                                currencyCode
                                            )}
                                        </div>
                                    </div>
                                    <div className="flex flex-col gap-1 shrink-0">
                                        {lineId && orderId && (
                                            <Button
                                                text={
                                                    isReceiptsOpen
                                                        ? "Ocultar recep."
                                                        : "Recepciones"
                                                }
                                                stylingMode="outlined"
                                                height={28}
                                                onClick={() =>
                                                    setReceiptsLine(
                                                        isReceiptsOpen ? null : line
                                                    )
                                                }
                                            />
                                        )}
                                        {canModify && state === "purchase" && (
                                            <Button
                                                text="Cerrar resto"
                                                stylingMode="outlined"
                                                height={28}
                                                disabled={!!busy}
                                                onClick={() => setCloseLine(line)}
                                            />
                                        )}
                                    </div>
                                </div>
                                {isReceiptsOpen && orderId && receiptsLineId && (
                                    <PoLineReceiptsPanel
                                        purchaseOrderId={orderId}
                                        lineId={receiptsLineId}
                                        lineLabel={receiptsLineLabel}
                                        onClose={() => setReceiptsLine(null)}
                                    />
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );

    const adjustmentsTab = (
        <div className="flex flex-col gap-3">
            {loading ? (
                <GenericCardSkeleton title="Ajustes" rows={3} />
            ) : (
                <>
                    <div className="max-h-48 overflow-auto border border-main/10 rounded-dx">
                        {adjustments.length === 0 && (
                            <p className="text-sm text-main/60 p-2">Sin ajustes</p>
                        )}
                        {adjustments.map((row, idx) => {
                            const adjId = asString(pickField(row, "id"), String(idx));
                            return (
                                <div
                                    key={adjId}
                                    className="flex items-start justify-between gap-2 px-3 py-2 border-b border-main/5 last:border-0"
                                >
                                    <div className="min-w-0">
                                        <div className="text-sm font-medium">
                                            {formatMoney(
                                                pickField(row, "amount"),
                                                currencyCode
                                            )}{" "}
                                            <span className="text-main/55 text-xs">
                                                {asString(
                                                    pickField(
                                                        row,
                                                        "adjustment_mode",
                                                        "adjustmentMode"
                                                    ),
                                                    "valuation"
                                                )}
                                            </span>
                                        </div>
                                        <div className="text-xs text-main/60 truncate">
                                            {asString(pickField(row, "note"), "Sin nota")}
                                        </div>
                                    </div>
                                    {canEdit && (
                                        <div className="flex gap-1 shrink-0">
                                            <Button
                                                icon="edit"
                                                stylingMode="text"
                                                hint="Editar"
                                                disabled={!!busy}
                                                onClick={() => startEditAdj(row)}
                                            />
                                            <Button
                                                icon="trash"
                                                stylingMode="text"
                                                hint="Eliminar"
                                                disabled={!!busy}
                                                onClick={() => void handleDeleteAdjustment(adjId)}
                                            />
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>

                    {canEdit && (
                        <GenericSectionCard
                            title={editingAdjId ? "Editar ajuste" : "Nuevo ajuste"}
                            className="!border-variant/20"
                            bodyClassName="grid grid-cols-1 md:grid-cols-2 gap-2 !border-variant/20"
                        >
                            <div className="flex flex-col gap-1">
                                <label className="text-xs text-main/60">Monto *</label>
                                <NumberBox
                                    value={
                                        adjDraft.amount === ""
                                            ? undefined
                                            : Number(adjDraft.amount)
                                    }
                                    onValueChanged={(e) =>
                                        setAdjDraft((prev) => ({
                                            ...prev,
                                            amount: e.value ?? "",
                                        }))
                                    }
                                    stylingMode="filled"
                                />
                            </div>
                            <div className="flex flex-col gap-1">
                                <label className="text-xs text-main/60">Modo</label>
                                <SelectBox
                                    dataSource={ADJUSTMENT_MODES}
                                    valueExpr="value"
                                    displayExpr="label"
                                    value={adjDraft.adjustmentMode || "valuation"}
                                    onValueChanged={(e) => {
                                        if (!e.event) return;
                                        setAdjDraft((prev) => ({
                                            ...prev,
                                            adjustmentMode: String(
                                                e.value ?? "valuation"
                                            ),
                                        }));
                                    }}
                                    stylingMode="filled"
                                    dropDownOptions={{
                                        wrapperAttr: { class: "popup-menu-container" },
                                    }}
                                />
                            </div>
                            <div className="flex flex-col gap-1 md:col-span-2">
                                <label className="text-xs text-main/60">Nota</label>
                                <TextArea
                                    value={adjDraft.note || ""}
                                    onValueChanged={(e) =>
                                        setAdjDraft((prev) => ({
                                            ...prev,
                                            note: String(e.value ?? "") || null,
                                        }))
                                    }
                                    height={70}
                                    stylingMode="filled"
                                />
                            </div>
                            <div className="md:col-span-2 flex justify-end gap-2">
                                {editingAdjId && (
                                    <Button
                                        text="Cancelar edición"
                                        stylingMode="text"
                                        onClick={() => {
                                            setEditingAdjId(null);
                                            setAdjDraft(emptyAdj());
                                        }}
                                    />
                                )}
                                <Button
                                    text={
                                        busy === "adj"
                                            ? "Guardando…"
                                            : editingAdjId
                                              ? "Actualizar ajuste"
                                              : "Agregar ajuste"
                                    }
                                    type="default"
                                    stylingMode="contained"
                                    disabled={!!busy}
                                    onClick={() => void handleSaveAdjustment()}
                                    className="!bg-focus-300 !text-variant !rounded-dx"
                                />
                            </div>
                        </GenericSectionCard>
                    )}
                </>
            )}
        </div>
    );

    const tabs: ITabItem[] = [
        { id: "summary", label: "Resumen", content: summaryTab },
        { id: "lines", label: `Líneas (${lines.length})`, content: linesTab },
        {
            id: "adjustments",
            label: `Ajustes (${adjustments.length})`,
            content: adjustmentsTab,
        },
    ];

    const titleName = order
        ? asString(pickField(order, "name"), getOrderId(order).slice(0, 8) || "OC")
        : "Orden de compra";

    return (
        <>
            <Popup
                visible={isOpen && !!orderId}
                onHiding={onClose}
                onHidden={onHidden}
                dragEnabled={false}
                hideOnOutsideClick
                showCloseButton
                showTitle
                title={titleName}
                width={760}
                height="auto"
                maxHeight="90vh"
                className="custom-popup"
                deferRendering={false}
                onShown={(e) => e.component.repaint()}
            >
                <Position at="center" my="center" />
                <div className="p-4 text-main">
                    <GenericTabs tabs={tabs} defaultTabId="summary" />
                </div>
                <ToolbarItem
                    widget="dxButton"
                    toolbar="bottom"
                    location="after"
                    options={{ text: "Cerrar", onClick: onClose }}
                />
            </Popup>

            <ReasonPromptModal
                isOpen={cancelOpen}
                title="Cancelar orden de compra"
                description="Esta acción cancela la OC completa. El motivo es obligatorio."
                confirmText="Cancelar OC"
                saving={busy === "cancel"}
                onClose={() => setCancelOpen(false)}
                onConfirm={handleCancel}
            />

            <ReasonPromptModal
                isOpen={!!closeLine}
                title="Cerrar resto de línea"
                description="Cierra la cantidad pendiente de recepción de la línea seleccionada."
                confirmText="Cerrar resto"
                saving={busy === "close-line"}
                onClose={() => setCloseLine(null)}
                onConfirm={handleCloseRemaining}
            />
        </>
    );
}
