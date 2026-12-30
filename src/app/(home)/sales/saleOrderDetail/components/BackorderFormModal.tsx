"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckBox } from "devextreme-react/check-box";
import DateBox from "devextreme-react/date-box";
import { NumberBox } from "devextreme-react/number-box";
import { Popup } from "devextreme-react/popup";
import { TextArea } from "devextreme-react/text-area";
import notify from "devextreme/ui/notify";
import { Button, SelectBox } from "@repo/devextreme";
import {
    IFBackorder,
    IFSaleOrderLine,
} from "@repo/api-contracts/erp";
import { backordersService } from "@repo/erp-services/priceLists/backorders.service";
import { parseSaleOrderError } from "@repo/erp-services/errors/saleOrders.errors";
import { useAuth } from "@/contexts/AuthContext";

interface BackorderFormModalProps {
    isOpen: boolean;
    mode: "create" | "edit";
    lines: IFSaleOrderLine[];
    backorder: IFBackorder | null;
    /** En alta: línea preseleccionada (p. ej. desde la grilla de líneas). */
    initialLineId?: string | null;
    /** Si hay `initialLineId`, el selector de línea queda solo lectura. */
    lineReadOnly?: boolean;
    onClose: () => void;
    onHidden?: () => void;
    onSuccess: () => void;
}

const toIsoDate = (value: string | number | Date): string => {
    const d = new Date(value);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
};

const lineLabel = (line: IFSaleOrderLine | null | undefined) => {
    if (!line) return "";
    const sku = line.itemSku ? ` · ${line.itemSku}` : "";
    return `${line.name || "Línea"}${sku} (cant. ${line.productUomQty})`;
};

/** Alta manual o edición de promise_date / notes / set_promised. */
export default function BackorderFormModal({
    isOpen,
    mode,
    lines,
    backorder,
    initialLineId = null,
    lineReadOnly = false,
    onClose,
    onHidden,
    onSuccess,
}: BackorderFormModalProps) {
    const { token, currentCompany } = useAuth();
    const isEdit = mode === "edit";
    const lockLine = !isEdit && lineReadOnly && Boolean(initialLineId);

    const [lineId, setLineId] = useState<string | null>(null);
    const [qty, setQty] = useState(1);
    const [promiseDate, setPromiseDate] = useState<string | number | Date | null>(null);
    const [notes, setNotes] = useState("");
    const [setPromised, setSetPromised] = useState(false);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!isOpen) return;
        if (isEdit && backorder) {
            setLineId(backorder.saleOrderLineId);
            setQty(backorder.qtyOpen || backorder.qtyBackordered || 1);
            setPromiseDate(backorder.promiseDate || null);
            setNotes(backorder.notes || "");
            setSetPromised(backorder.state === "promised");
        } else {
            const preselected = initialLineId
                ? lines.find((l) => l.id === initialLineId) || null
                : null;
            setLineId(preselected?.id ?? null);
            setQty(preselected?.productUomQty && preselected.productUomQty > 0
                ? preselected.productUomQty
                : 1);
            setPromiseDate(null);
            setNotes("");
            setSetPromised(false);
        }
    }, [isOpen, isEdit, backorder, initialLineId, lines]);

    const selectedLine = useMemo(
        () => lines.find((l) => l.id === lineId) || null,
        [lines, lineId]
    );

    const canSubmit = isEdit
        ? Boolean(backorder) && !saving
        : Boolean(lineId) && qty > 0 && !saving;

    const handleSave = async () => {
        if (!token || !canSubmit) return;
        setSaving(true);
        try {
            if (isEdit && backorder) {
                await backordersService.update(
                    backorder.id,
                    {
                        promiseDate: promiseDate ? toIsoDate(promiseDate) : null,
                        notes: notes.trim() || null,
                        ...(setPromised && backorder.state !== "promised"
                            ? { setPromised: true }
                            : {}),
                    },
                    token,
                    currentCompany?.id
                );
                notify("Backorder actualizado", "success", 2500);
            } else {
                if (!lineId) return;
                await backordersService.create(
                    {
                        saleOrderLineId: lineId,
                        qty,
                        uomId: selectedLine?.productUomId || null,
                        promiseDate: promiseDate ? toIsoDate(promiseDate) : null,
                        notes: notes.trim() || null,
                    },
                    token,
                    currentCompany?.id
                );
                notify("Backorder creado", "success", 2500);
            }
            onSuccess();
            onClose();
        } catch (error) {
            notify(
                parseSaleOrderError(
                    error,
                    isEdit ? "No se pudo actualizar el pendiente" : "No se pudo crear el pendiente"
                ).message,
                "error",
                4500
            );
        } finally {
            setSaving(false);
        }
    };

    return (
        <Popup
            visible={isOpen}
            onHiding={() => {
                if (!saving) onClose();
            }}
            onHidden={onHidden}
            dragEnabled={false}
            hideOnOutsideClick={!saving}
            showCloseButton={!saving}
            showTitle={true}
            title={isEdit ? "Editar pendiente" : "Nuevo pendiente"}
            width={520}
            height="auto"
            className="rounded-dx"
        >
            <div className="flex flex-col gap-3 p-2 max-h-[78vh] overflow-y-auto custom-scrollbar">
                <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-medium text-main/80">
                        Línea del pedido{isEdit || lockLine ? "" : " *"}
                    </label>
                    <SelectBox
                        dataSource={lines}
                        valueExpr="id"
                        displayExpr={lineLabel}
                        value={lineId}
                        onValueChanged={(e) => {
                            if (!e.event || isEdit || lockLine) return;
                            setLineId(e.value || null);
                        }}
                        searchEnabled={!isEdit && !lockLine}
                        placeholder="Seleccione una línea..."
                        readOnly={isEdit || lockLine}
                        disabled={saving && !isEdit && !lockLine}
                        dropDownOptions={{ wrapperAttr: { class: "popup-menu-container" } }}
                        width="100%"
                    />
                </div>

                <div className="flex flex-row items-end gap-3 w-full">
                    {!isEdit && (
                        <div className="flex flex-col gap-1.5 w-[30%] min-w-0">
                            <label className="text-sm font-medium text-main/80">Cantidad *</label>
                            <NumberBox
                                value={qty}
                                onValueChanged={(e) => setQty(Number(e.value) || 0)}
                                min={0.01}
                                showSpinButtons
                                stylingMode="filled"
                                disabled={saving}
                                width="100%"
                            />
                        </div>
                    )}
                    <div className="flex flex-col gap-1.5 w-[70%] min-w-0">
                        <label className="text-sm font-medium text-main/80">Fecha promesa</label>
                        <DateBox
                            type="date"
                            value={promiseDate}
                            onValueChanged={(e) => setPromiseDate(e.value ?? null)}
                            displayFormat="dd/MM/yyyy"
                            showClearButton
                            stylingMode="filled"
                            disabled={saving}
                            className="!rounded-dx"
                            width="100%"
                        />
                    </div>
                </div>

                <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-medium text-main/80">Notas</label>
                    <TextArea
                        value={notes}
                        onValueChanged={(e) => setNotes(String(e.value ?? ""))}
                        height={80}
                        stylingMode="filled"
                        disabled={saving}
                    />
                </div>

                {isEdit && backorder?.state === "open" && (
                    <CheckBox
                        text="Marcar como prometido"
                        value={setPromised}
                        onValueChanged={(e) => setSetPromised(Boolean(e.value))}
                        disabled={saving}
                    />
                )}

                <div className="flex justify-end gap-2 pt-3 border-t border-main/10">
                    <Button text="Cancelar" stylingMode="text" onClick={onClose} disabled={saving} />
                    <Button
                        text={saving ? "Guardando..." : isEdit ? "Guardar" : "Crear pendiente"}
                        type="default"
                        stylingMode="contained"
                        onClick={() => void handleSave()}
                        disabled={!canSubmit}
                        className="!bg-focus-300 !text-variant"
                    />
                </div>
            </div>
        </Popup>
    );
}
