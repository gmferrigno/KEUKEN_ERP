"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Popup, Position, ToolbarItem } from "devextreme-react/popup";
import { NumberBox } from "devextreme-react/number-box";
import { TextBox } from "devextreme-react/text-box";
import { TextArea } from "devextreme-react/text-area";
import { Button, SelectBox } from "@repo/devextreme";
import { GenericSectionCard } from "@repo/custom-components";
import notify from "devextreme/ui/notify";
import CustomStore from "devextreme/data/custom_store";
import { useAuth } from "@/contexts/AuthContext";
import { ApiError } from "@repo/erp-api-client";
import {
    IFAccountingPaymentMethod,
    IFCashRegister,
    IFPaymentOrder,
    IFPaymentOrderCreate,
    IFPaymentOrderLineWrite,
    IFPaymentOrderMeanWrite,
    IFPaymentOrderUpdate,
    IFPaymentOrderWithholdingWrite,
    IFWithholdingTax,
} from "@repo/api-contracts/erp";
import { paymentOrdersService } from "@repo/erp-services/accountant/paymentOrders.service";
import { accountingPaymentMethodsService } from "@repo/erp-services/accountant/accountingPaymentMethods.service";
import { cashRegistersService } from "@repo/erp-services/accountant/cashRegisters.service";
import { withholdingsService } from "@repo/erp-services/accountant/withholdings.service";
import { providerService } from "@repo/erp-services/location_services/provider.service";
import {
    amountsBalance,
    asNumber,
    sumAmounts,
} from "../lib/paymentOrderFields";
import PaymentOrderDocumentField from "./paymentOrderDocumentField";

type LineDraft = { key: string; documentId: string; amount: number | null };
type MeanDraft = {
    key: string;
    paymentMethodId: string;
    amount: number | null;
    cashRegisterId: string;
    reference: string;
};
type WhDraft = {
    key: string;
    withholdingTaxId: string;
    amount: number | null;
    documentId: string;
    certificateNumber: string;
};

interface Props {
    isOpen: boolean;
    mode: "create" | "edit";
    order?: IFPaymentOrder | null;
    onClose: () => void;
    onSuccess: (id?: string) => void;
}

const newKey = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const emptyLine = (): LineDraft => ({
    key: newKey(),
    documentId: "",
    amount: null,
});
const emptyMean = (): MeanDraft => ({
    key: newKey(),
    paymentMethodId: "",
    amount: null,
    cashRegisterId: "",
    reference: "",
});
const emptyWh = (): WhDraft => ({
    key: newKey(),
    withholdingTaxId: "",
    amount: null,
    documentId: "",
    certificateNumber: "",
});

const mapError = (error: unknown, fallback: string) => {
    if (error instanceof ApiError && error.message) return error.message;
    if (error instanceof Error && error.message) return error.message;
    return fallback;
};

export default function PaymentOrderFormModal({
    isOpen,
    mode,
    order,
    onClose,
    onSuccess,
}: Props) {
    const { token, currentCompany } = useAuth();
    const [saving, setSaving] = useState(false);
    const [supplierId, setSupplierId] = useState("");
    const [reference, setReference] = useState("");
    const [note, setNote] = useState("");
    const [lines, setLines] = useState<LineDraft[]>([emptyLine()]);
    const [means, setMeans] = useState<MeanDraft[]>([emptyMean()]);
    const [withholdings, setWithholdings] = useState<WhDraft[]>([]);
    const [methods, setMethods] = useState<IFAccountingPaymentMethod[]>([]);
    const [registers, setRegisters] = useState<IFCashRegister[]>([]);
    const [taxes, setTaxes] = useState<IFWithholdingTax[]>([]);

    const reset = useCallback(() => {
        if (mode === "edit" && order) {
            setSupplierId(order.supplierId);
            setReference(order.reference || "");
            setNote(order.note || "");
            setLines(
                (order.lines || []).map((l) => ({
                    key: l.id || newKey(),
                    documentId: l.documentId,
                    amount: asNumber(l.amount),
                }))
            );
            setMeans(
                (order.means || []).map((m) => ({
                    key: m.id || newKey(),
                    paymentMethodId: m.paymentMethodId,
                    amount: asNumber(m.amount),
                    cashRegisterId: m.cashRegisterId || "",
                    reference: m.reference || "",
                }))
            );
            setWithholdings(
                (order.withholdings || []).map((w) => ({
                    key: w.id || newKey(),
                    withholdingTaxId: w.withholdingTaxId,
                    amount: asNumber(w.amount),
                    documentId: w.documentId || "",
                    certificateNumber: w.certificateNumber || "",
                }))
            );
            if (!(order.lines || []).length) setLines([emptyLine()]);
            if (!(order.means || []).length) setMeans([emptyMean()]);
            return;
        }
        setSupplierId("");
        setReference("");
        setNote("");
        setLines([emptyLine()]);
        setMeans([emptyMean()]);
        setWithholdings([]);
    }, [mode, order]);

    useEffect(() => {
        if (!isOpen) return;
        reset();
    }, [isOpen, reset]);

    useEffect(() => {
        if (!isOpen || !token || !currentCompany?.id) return;
        accountingPaymentMethodsService
            .getAll({ activeOnly: true }, token, currentCompany.id)
            .then((res) => setMethods(res.items || []))
            .catch(() => setMethods([]));
        cashRegistersService
            .getAll(token, currentCompany.id)
            .then((res) => setRegisters(res.items || []))
            .catch(() => setRegisters([]));
        withholdingsService
            .getTaxes({ includeInactive: false }, token, currentCompany.id)
            .then((res) => setTaxes(res.items || []))
            .catch(() => setTaxes([]));
    }, [isOpen, token, currentCompany?.id]);

    const suppliersStore = useMemo(
        () =>
            new CustomStore({
                key: "id",
                load: async (opts: any) => {
                    if (!token || !currentCompany?.id) return { data: [], totalCount: 0 };
                    const res = await providerService.getOptions(
                        {
                            q: opts.searchValue,
                            limit: 50,
                            offset: opts.skip || 0,
                            companyId: currentCompany.id,
                        },
                        token
                    );
                    return { data: res.items, totalCount: res.metadata.totalItems };
                },
                byKey: async (key: string) => ({ id: key, label: key }),
            }),
        [token, currentCompany?.id]
    );

    const linesTotal = sumAmounts(lines.map((l) => l.amount));
    const meansTotal = sumAmounts(means.map((m) => m.amount));
    const whTotal = sumAmounts(withholdings.map((w) => w.amount));
    const balanced = amountsBalance(linesTotal, meansTotal, whTotal);

    const buildLines = (): IFPaymentOrderLineWrite[] | null => {
        const out: IFPaymentOrderLineWrite[] = [];
        for (const row of lines) {
            if (!row.documentId.trim() || row.amount == null || row.amount <= 0) {
                notify("Cada línea necesita documentId e importe", "warning", 3000);
                return null;
            }
            out.push({ documentId: row.documentId.trim(), amount: row.amount });
        }
        if (!out.length) {
            notify("Agregá al menos una línea", "warning", 2500);
            return null;
        }
        return out;
    };

    const buildMeans = (): IFPaymentOrderMeanWrite[] | null => {
        const out: IFPaymentOrderMeanWrite[] = [];
        for (const row of means) {
            if (!row.paymentMethodId || row.amount == null || row.amount <= 0) {
                notify("Cada medio necesita método e importe", "warning", 3000);
                return null;
            }
            out.push({
                paymentMethodId: row.paymentMethodId,
                amount: row.amount,
                cashRegisterId: row.cashRegisterId || null,
                reference: row.reference.trim() || null,
            });
        }
        if (!out.length) {
            notify("Agregá al menos un medio de pago", "warning", 2500);
            return null;
        }
        return out;
    };

    const buildWithholdings = (): IFPaymentOrderWithholdingWrite[] | null => {
        const out: IFPaymentOrderWithholdingWrite[] = [];
        for (const row of withholdings) {
            if (!row.withholdingTaxId || row.amount == null || row.amount < 0) {
                notify("Cada retención necesita impuesto e importe", "warning", 3000);
                return null;
            }
            out.push({
                withholdingTaxId: row.withholdingTaxId,
                amount: row.amount,
                documentId: row.documentId.trim() || null,
                certificateNumber: row.certificateNumber.trim() || null,
            });
        }
        return out;
    };

    const handleSubmit = async () => {
        if (!token || !currentCompany?.id) return;
        if (mode === "create" && !supplierId) {
            notify("Seleccioná un proveedor", "warning", 2500);
            return;
        }
        const writeLines = buildLines();
        if (!writeLines) return;
        const writeMeans = buildMeans();
        if (!writeMeans) return;
        const writeWh = buildWithholdings();
        if (!writeWh) return;
        if (!amountsBalance(linesTotal, meansTotal, whTotal)) {
            notify(
                "Las líneas deben equilibrar con medios + retenciones",
                "warning",
                4000
            );
            return;
        }

        setSaving(true);
        try {
            if (mode === "create") {
                const payload: IFPaymentOrderCreate = {
                    companyId: currentCompany.id,
                    supplierId,
                    reference: reference.trim() || null,
                    note: note.trim() || null,
                    lines: writeLines,
                    means: writeMeans,
                    withholdings: writeWh,
                };
                const created = await paymentOrdersService.create(payload, token);
                notify("Orden de pago creada", "success", 2500);
                onSuccess(created.id);
                onClose();
            } else if (order?.id) {
                const payload: IFPaymentOrderUpdate = {
                    reference: reference.trim() || null,
                    note: note.trim() || null,
                    lines: writeLines,
                    means: writeMeans,
                    withholdings: writeWh,
                };
                await paymentOrdersService.update(
                    order.id,
                    payload,
                    token,
                    currentCompany.id
                );
                notify("Orden de pago actualizada", "success", 2500);
                onSuccess(order.id);
                onClose();
            }
        } catch (error) {
            notify(mapError(error, "No se pudo guardar la orden"), "error", 4000);
        } finally {
            setSaving(false);
        }
    };

    return (
        <Popup
            visible={isOpen}
            onHiding={onClose}
            dragEnabled={false}
            hideOnOutsideClick={!saving}
            showCloseButton={!saving}
            showTitle
            title={mode === "create" ? "Nueva orden de pago" : "Editar orden de pago"}
            width={860}
            height="auto"
            maxHeight="92vh"
            className="custom-popup"
            deferRendering={false}
        >
            <Position at="center" my="center" />
            <div className="flex flex-col gap-3 p-3 text-main max-h-[75vh] overflow-auto">
                <GenericSectionCard
                    title="Cabecera"
                    className="!border-variant/20"
                    bodyClassName="grid grid-cols-1 md:grid-cols-2 gap-2 !border-variant/20"
                >
                    <div className="flex flex-col gap-1 md:col-span-2">
                        <label className="text-xs text-main/60">Proveedor *</label>
                        <SelectBox
                            dataSource={suppliersStore}
                            valueExpr="id"
                            displayExpr="label"
                            value={supplierId || null}
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setSupplierId(String(e.value || ""));
                            }}
                            searchEnabled
                            stylingMode="filled"
                            disabled={mode === "edit" || saving}
                            dropDownOptions={{
                                wrapperAttr: { class: "popup-menu-container" },
                            }}
                        />
                    </div>
                    <div className="flex flex-col gap-1">
                        <label className="text-xs text-main/60">Referencia</label>
                        <TextBox
                            value={reference}
                            onValueChanged={(e) => setReference(String(e.value ?? ""))}
                            stylingMode="filled"
                            disabled={saving}
                        />
                    </div>
                    <div className="flex flex-col gap-1 md:col-span-2">
                        <label className="text-xs text-main/60">Nota</label>
                        <TextArea
                            value={note}
                            onValueChanged={(e) => setNote(String(e.value ?? ""))}
                            height={60}
                            stylingMode="filled"
                            disabled={saving}
                        />
                    </div>
                </GenericSectionCard>

                <GenericSectionCard
                    title={`Líneas (total ${linesTotal.toFixed(2)})`}
                    className="!border-variant/20"
                    bodyClassName="flex flex-col gap-2 !border-variant/20"
                    headerRight={
                        <Button
                            text="Agregar"
                            icon="plus"
                            stylingMode="outlined"
                            disabled={saving}
                            onClick={() => setLines((p) => [...p, emptyLine()])}
                        />
                    }
                >
                    {!supplierId && mode === "create" && (
                        <p className="text-xs text-main/55 m-0">
                            Elegí un proveedor para listar sus facturas.
                        </p>
                    )}
                    {lines.map((row) => (
                        <div
                            key={row.key}
                            className="grid grid-cols-1 md:grid-cols-[minmax(0,1.4fr)_8rem_2.5rem] gap-2 items-end"
                        >
                            <PaymentOrderDocumentField
                                value={row.documentId}
                                supplierId={supplierId}
                                disabled={saving}
                                onChange={(documentId, suggestedAmount) => {
                                    setLines((prev) =>
                                        prev.map((l) =>
                                            l.key === row.key
                                                ? {
                                                      ...l,
                                                      documentId,
                                                      amount:
                                                          l.amount == null &&
                                                          suggestedAmount != null
                                                              ? suggestedAmount
                                                              : l.amount,
                                                  }
                                                : l
                                        )
                                    );
                                }}
                            />
                            <NumberBox
                                value={row.amount ?? undefined}
                                onValueChanged={(e) =>
                                    setLines((prev) =>
                                        prev.map((l) =>
                                            l.key === row.key
                                                ? {
                                                      ...l,
                                                      amount:
                                                          e.value == null
                                                              ? null
                                                              : Number(e.value),
                                                  }
                                                : l
                                        )
                                    )
                                }
                                min={0}
                                format="#,##0.00"
                                stylingMode="filled"
                                disabled={saving}
                            />
                            <Button
                                icon="trash"
                                stylingMode="text"
                                disabled={saving || lines.length <= 1}
                                onClick={() =>
                                    setLines((prev) =>
                                        prev.filter((l) => l.key !== row.key)
                                    )
                                }
                            />
                        </div>
                    ))}
                </GenericSectionCard>

                <GenericSectionCard
                    title={`Medios (total ${meansTotal.toFixed(2)})`}
                    className="!border-variant/20"
                    bodyClassName="flex flex-col gap-2 !border-variant/20"
                    headerRight={
                        <Button
                            text="Agregar"
                            icon="plus"
                            stylingMode="outlined"
                            disabled={saving}
                            onClick={() => setMeans((p) => [...p, emptyMean()])}
                        />
                    }
                >
                    {means.map((row) => (
                        <div
                            key={row.key}
                            className="grid grid-cols-1 md:grid-cols-[1.2fr_8rem_1fr_1fr_2.5rem] gap-2 items-end"
                        >
                            <SelectBox
                                dataSource={methods}
                                valueExpr="id"
                                displayExpr={(item: IFAccountingPaymentMethod) =>
                                    item ? `${item.code} · ${item.name}` : ""
                                }
                                value={row.paymentMethodId || null}
                                onValueChanged={(e) => {
                                    if (!e.event) return;
                                    setMeans((prev) =>
                                        prev.map((m) =>
                                            m.key === row.key
                                                ? {
                                                      ...m,
                                                      paymentMethodId: String(
                                                          e.value || ""
                                                      ),
                                                  }
                                                : m
                                        )
                                    );
                                }}
                                searchEnabled
                                stylingMode="filled"
                                disabled={saving}
                                dropDownOptions={{
                                    wrapperAttr: { class: "popup-menu-container" },
                                }}
                            />
                            <NumberBox
                                value={row.amount ?? undefined}
                                onValueChanged={(e) =>
                                    setMeans((prev) =>
                                        prev.map((m) =>
                                            m.key === row.key
                                                ? {
                                                      ...m,
                                                      amount:
                                                          e.value == null
                                                              ? null
                                                              : Number(e.value),
                                                  }
                                                : m
                                        )
                                    )
                                }
                                min={0}
                                format="#,##0.00"
                                stylingMode="filled"
                                disabled={saving}
                            />
                            <SelectBox
                                dataSource={registers}
                                valueExpr="id"
                                displayExpr="name"
                                value={row.cashRegisterId || null}
                                onValueChanged={(e) => {
                                    if (!e.event) return;
                                    setMeans((prev) =>
                                        prev.map((m) =>
                                            m.key === row.key
                                                ? {
                                                      ...m,
                                                      cashRegisterId: String(
                                                          e.value || ""
                                                      ),
                                                  }
                                                : m
                                        )
                                    );
                                }}
                                searchEnabled
                                showClearButton
                                placeholder="Caja (opc.)"
                                stylingMode="filled"
                                disabled={saving}
                                dropDownOptions={{
                                    wrapperAttr: { class: "popup-menu-container" },
                                }}
                            />
                            <TextBox
                                value={row.reference}
                                onValueChanged={(e) =>
                                    setMeans((prev) =>
                                        prev.map((m) =>
                                            m.key === row.key
                                                ? {
                                                      ...m,
                                                      reference: String(e.value ?? ""),
                                                  }
                                                : m
                                        )
                                    )
                                }
                                placeholder="Ref."
                                stylingMode="filled"
                                disabled={saving}
                            />
                            <Button
                                icon="trash"
                                stylingMode="text"
                                disabled={saving || means.length <= 1}
                                onClick={() =>
                                    setMeans((prev) =>
                                        prev.filter((m) => m.key !== row.key)
                                    )
                                }
                            />
                        </div>
                    ))}
                </GenericSectionCard>

                <GenericSectionCard
                    title={`Retenciones (total ${whTotal.toFixed(2)})`}
                    className="!border-variant/20"
                    bodyClassName="flex flex-col gap-2 !border-variant/20"
                    headerRight={
                        <Button
                            text="Agregar"
                            icon="plus"
                            stylingMode="outlined"
                            disabled={saving}
                            onClick={() => setWithholdings((p) => [...p, emptyWh()])}
                        />
                    }
                >
                    {withholdings.length === 0 && (
                        <p className="text-xs text-main/55 m-0">Sin retenciones</p>
                    )}
                    {withholdings.map((row) => (
                        <div
                            key={row.key}
                            className="grid grid-cols-1 md:grid-cols-[1.2fr_8rem_1fr_1fr_2.5rem] gap-2 items-end"
                        >
                            <SelectBox
                                dataSource={taxes}
                                valueExpr="id"
                                displayExpr={(item: IFWithholdingTax) =>
                                    item ? `${item.code} · ${item.name}` : ""
                                }
                                value={row.withholdingTaxId || null}
                                onValueChanged={(e) => {
                                    if (!e.event) return;
                                    setWithholdings((prev) =>
                                        prev.map((w) =>
                                            w.key === row.key
                                                ? {
                                                      ...w,
                                                      withholdingTaxId: String(
                                                          e.value || ""
                                                      ),
                                                  }
                                                : w
                                        )
                                    );
                                }}
                                searchEnabled
                                stylingMode="filled"
                                disabled={saving}
                                placeholder={
                                    taxes.length ? "Impuesto" : "Sin catálogo"
                                }
                                dropDownOptions={{
                                    wrapperAttr: { class: "popup-menu-container" },
                                }}
                            />
                            <NumberBox
                                value={row.amount ?? undefined}
                                onValueChanged={(e) =>
                                    setWithholdings((prev) =>
                                        prev.map((w) =>
                                            w.key === row.key
                                                ? {
                                                      ...w,
                                                      amount:
                                                          e.value == null
                                                              ? null
                                                              : Number(e.value),
                                                  }
                                                : w
                                        )
                                    )
                                }
                                min={0}
                                format="#,##0.00"
                                stylingMode="filled"
                                disabled={saving}
                            />
                            <TextBox
                                value={row.documentId}
                                onValueChanged={(e) =>
                                    setWithholdings((prev) =>
                                        prev.map((w) =>
                                            w.key === row.key
                                                ? {
                                                      ...w,
                                                      documentId: String(e.value ?? ""),
                                                  }
                                                : w
                                        )
                                    )
                                }
                                placeholder="documentId opc."
                                stylingMode="filled"
                                disabled={saving}
                            />
                            <TextBox
                                value={row.certificateNumber}
                                onValueChanged={(e) =>
                                    setWithholdings((prev) =>
                                        prev.map((w) =>
                                            w.key === row.key
                                                ? {
                                                      ...w,
                                                      certificateNumber: String(
                                                          e.value ?? ""
                                                      ),
                                                  }
                                                : w
                                        )
                                    )
                                }
                                placeholder="Cert. opc."
                                stylingMode="filled"
                                disabled={saving}
                            />
                            <Button
                                icon="trash"
                                stylingMode="text"
                                disabled={saving}
                                onClick={() =>
                                    setWithholdings((prev) =>
                                        prev.filter((w) => w.key !== row.key)
                                    )
                                }
                            />
                        </div>
                    ))}
                </GenericSectionCard>

                <p
                    className={`text-xs m-0 ${
                        balanced ? "text-main/55" : "text-error"
                    }`}
                >
                    Balance: líneas {linesTotal.toFixed(2)} = medios{" "}
                    {meansTotal.toFixed(2)} + retenciones {whTotal.toFixed(2)}
                    {balanced ? " ✓" : " (desbalanceado)"}
                </p>
            </div>

            <ToolbarItem
                widget="dxButton"
                toolbar="bottom"
                location="after"
                options={{ text: "Cancelar", onClick: onClose, disabled: saving }}
            />
            <ToolbarItem toolbar="bottom" location="after">
                <Button
                    text={
                        saving
                            ? "Guardando…"
                            : mode === "create"
                              ? "Crear borrador"
                              : "Guardar"
                    }
                    type="default"
                    stylingMode="contained"
                    disabled={saving || !balanced}
                    onClick={() => void handleSubmit()}
                    className="!bg-focus-300 !text-variant !rounded-dx"
                />
            </ToolbarItem>
        </Popup>
    );
}
