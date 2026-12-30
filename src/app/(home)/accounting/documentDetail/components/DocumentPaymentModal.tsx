"use client";

import { useEffect, useMemo, useState } from "react";
import { Popup, Position, ToolbarItem } from "devextreme-react/popup";
import { NumberBox } from "devextreme-react/number-box";
import { TextBox } from "devextreme-react/text-box";
import { Button, SelectBox } from "@repo/devextreme";
import { GenericSectionCard } from "@repo/custom-components";
import notify from "devextreme/ui/notify";
import { useAuth } from "@/contexts/AuthContext";
import { ApiError } from "@repo/erp-api-client";
import {
    IFAccountingPaymentMethod,
    IFDocumentPaymentAllocation,
    IFDocumentPaymentCreate,
    IFWithholdingTax,
} from "@repo/api-contracts/erp";
import { documentsService } from "@repo/erp-services/documents.service";
import { accountingPaymentMethodsService } from "@repo/erp-services/accountant/accountingPaymentMethods.service";
import { withholdingsService } from "@repo/erp-services/accountant/withholdings.service";
import { asString, pickField } from "../lib/recordFields";

type AllocDraft = {
    key: string;
    scheduleId: string;
    documentLineId: string;
    amount: number | null;
};

type WithholdingDraft = {
    key: string;
    withholdingTaxId: string;
    amount: number | null;
};

interface Props {
    isOpen: boolean;
    documentId: string;
    schedule: Record<string, unknown>[];
    onClose: () => void;
    onSuccess: () => void;
}

const newKey = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const mapError = (error: unknown, fallback: string) => {
    if (error instanceof ApiError && error.message) return error.message;
    if (error instanceof Error && error.message) return error.message;
    return fallback;
};

/** Registra pago parcial con imputación a cuotas y retenciones. */
export default function DocumentPaymentModal({
    isOpen,
    documentId,
    schedule,
    onClose,
    onSuccess,
}: Props) {
    const { token, currentCompany } = useAuth();
    const [saving, setSaving] = useState(false);
    const [amount, setAmount] = useState<number | null>(null);
    const [paymentMethodId, setPaymentMethodId] = useState("");
    const [reference, setReference] = useState("");
    const [methods, setMethods] = useState<IFAccountingPaymentMethod[]>([]);
    const [taxes, setTaxes] = useState<IFWithholdingTax[]>([]);
    const [allocations, setAllocations] = useState<AllocDraft[]>([]);
    const [withholdings, setWithholdings] = useState<WithholdingDraft[]>([]);

    const scheduleOptions = useMemo(
        () =>
            schedule.map((row, idx) => {
                const id = asString(pickField(row, "id", "schedule_id", "scheduleId"), "");
                const seq = asString(pickField(row, "sequence", "seq"), String(idx + 1));
                const due = asString(pickField(row, "due_date", "dueDate"), "");
                const amt = asString(pickField(row, "amount"), "");
                return {
                    id,
                    label: id
                        ? `Cuota ${seq}${due ? ` · ${due}` : ""}${amt ? ` · ${amt}` : ""}`
                        : `Fila ${idx + 1}`,
                    documentLineId: asString(
                        pickField(row, "document_line_id", "documentLineId"),
                        ""
                    ),
                };
            }).filter((o) => o.id),
        [schedule]
    );

    useEffect(() => {
        if (!isOpen) return;
        setAmount(null);
        setPaymentMethodId("");
        setReference("");
        setAllocations([]);
        setWithholdings([]);

        if (!token) return;
        accountingPaymentMethodsService
            .getAll({ activeOnly: true }, token, currentCompany?.id)
            .then((res) => setMethods(res.items || []))
            .catch(() => setMethods([]));

        withholdingsService
            .getTaxes({ includeInactive: false }, token, currentCompany?.id)
            .then((res) => setTaxes(res.items || []))
            .catch(() => setTaxes([]));
    }, [isOpen, token, currentCompany?.id]);

    const addAllocation = () => {
        const first = scheduleOptions[0];
        setAllocations((prev) => [
            ...prev,
            {
                key: newKey(),
                scheduleId: first?.id || "",
                documentLineId: first?.documentLineId || "",
                amount: null,
            },
        ]);
    };

    const addWithholding = () => {
        setWithholdings((prev) => [
            ...prev,
            { key: newKey(), withholdingTaxId: "", amount: null },
        ]);
    };

    const handleSubmit = async () => {
        if (!token || !currentCompany?.id) return;
        if (amount == null || amount <= 0) {
            notify("Ingresá un importe de pago válido", "warning", 2500);
            return;
        }
        if (!paymentMethodId) {
            notify("Seleccioná un medio de pago", "warning", 2500);
            return;
        }

        const allocPayload: IFDocumentPaymentAllocation[] = [];
        for (const row of allocations) {
            if (!row.scheduleId || row.amount == null || row.amount <= 0) {
                notify("Cada imputación necesita cuota e importe", "warning", 3000);
                return;
            }
            allocPayload.push({
                scheduleId: row.scheduleId,
                documentLineId: row.documentLineId || null,
                amount: row.amount,
            });
        }

        const whPayload: Record<string, unknown>[] = [];
        for (const row of withholdings) {
            if (!row.withholdingTaxId || row.amount == null || row.amount < 0) {
                notify("Cada retención necesita impuesto e importe", "warning", 3000);
                return;
            }
            whPayload.push({
                withholding_tax_id: row.withholdingTaxId,
                withholdingTaxId: row.withholdingTaxId,
                amount: row.amount,
            });
        }

        const payload: IFDocumentPaymentCreate = {
            companyId: currentCompany.id,
            amount,
            paymentMethodId,
            reference: reference.trim() || null,
            allocations: allocPayload.length ? allocPayload : undefined,
            withholdings: whPayload.length ? whPayload : undefined,
        };

        setSaving(true);
        try {
            await documentsService.createPayment(documentId, payload, token);
            notify("Pago registrado", "success", 2500);
            onSuccess();
            onClose();
        } catch (error) {
            notify(mapError(error, "No se pudo registrar el pago"), "error", 4000);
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
            title="Registrar pago"
            width={720}
            height="auto"
            maxHeight="90vh"
            className="custom-popup"
            deferRendering={false}
        >
            <Position at="center" my="center" />
            <div className="flex flex-col gap-3 p-3 text-main max-h-[75vh] overflow-auto">
                <GenericSectionCard
                    title="Pago"
                    className="!border-variant/20"
                    bodyClassName="grid grid-cols-1 md:grid-cols-2 gap-2 !border-variant/20"
                >
                    <div className="flex flex-col gap-1">
                        <label className="text-xs text-main/60">Importe *</label>
                        <NumberBox
                            value={amount ?? undefined}
                            onValueChanged={(e) =>
                                setAmount(e.value == null ? null : Number(e.value))
                            }
                            min={0}
                            format="#,##0.00"
                            stylingMode="filled"
                            disabled={saving}
                        />
                    </div>
                    <div className="flex flex-col gap-1">
                        <label className="text-xs text-main/60">Medio de pago *</label>
                        <SelectBox
                            dataSource={methods}
                            valueExpr="id"
                            displayExpr={(item: IFAccountingPaymentMethod) =>
                                item ? `${item.code} · ${item.name}` : ""
                            }
                            value={paymentMethodId || null}
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setPaymentMethodId(String(e.value || ""));
                            }}
                            searchEnabled
                            placeholder={
                                methods.length
                                    ? "Seleccionar..."
                                    : "Cargando / sin medios..."
                            }
                            disabled={saving || !methods.length}
                            stylingMode="filled"
                            dropDownOptions={{
                                wrapperAttr: { class: "popup-menu-container" },
                            }}
                        />
                    </div>
                    <div className="flex flex-col gap-1 md:col-span-2">
                        <label className="text-xs text-main/60">Referencia</label>
                        <TextBox
                            value={reference}
                            onValueChanged={(e) =>
                                setReference(String(e.value ?? ""))
                            }
                            stylingMode="filled"
                            disabled={saving}
                        />
                    </div>
                </GenericSectionCard>

                <GenericSectionCard
                    title="Imputación a cuotas"
                    className="!border-variant/20"
                    bodyClassName="flex flex-col gap-2 !border-variant/20"
                    headerRight={
                        <Button
                            text="Agregar"
                            icon="plus"
                            stylingMode="outlined"
                            disabled={saving || !scheduleOptions.length}
                            onClick={addAllocation}
                        />
                    }
                >
                    {!scheduleOptions.length && (
                        <p className="text-xs text-main/55 m-0">
                            Este comprobante no tiene plan de cuotas cargado. Podés
                            registrar el pago sin imputaciones.
                        </p>
                    )}
                    {allocations.map((row) => (
                        <div
                            key={row.key}
                            className="grid grid-cols-1 md:grid-cols-[1fr_8rem_2.5rem] gap-2 items-end"
                        >
                            <SelectBox
                                dataSource={scheduleOptions}
                                valueExpr="id"
                                displayExpr="label"
                                value={row.scheduleId || null}
                                onValueChanged={(e) => {
                                    if (!e.event) return;
                                    const opt = scheduleOptions.find(
                                        (o) => o.id === e.value
                                    );
                                    setAllocations((prev) =>
                                        prev.map((a) =>
                                            a.key === row.key
                                                ? {
                                                      ...a,
                                                      scheduleId: String(e.value || ""),
                                                      documentLineId:
                                                          opt?.documentLineId || "",
                                                  }
                                                : a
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
                                    setAllocations((prev) =>
                                        prev.map((a) =>
                                            a.key === row.key
                                                ? {
                                                      ...a,
                                                      amount:
                                                          e.value == null
                                                              ? null
                                                              : Number(e.value),
                                                  }
                                                : a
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
                                disabled={saving}
                                onClick={() =>
                                    setAllocations((prev) =>
                                        prev.filter((a) => a.key !== row.key)
                                    )
                                }
                            />
                        </div>
                    ))}
                </GenericSectionCard>

                <GenericSectionCard
                    title="Retenciones"
                    className="!border-variant/20"
                    bodyClassName="flex flex-col gap-2 !border-variant/20"
                    headerRight={
                        <Button
                            text="Agregar"
                            icon="plus"
                            stylingMode="outlined"
                            disabled={saving}
                            onClick={addWithholding}
                        />
                    }
                >
                    {withholdings.length === 0 && (
                        <p className="text-xs text-main/55 m-0">Sin retenciones</p>
                    )}
                    {withholdings.map((row) => (
                        <div
                            key={row.key}
                            className="grid grid-cols-1 md:grid-cols-[1fr_8rem_2.5rem] gap-2 items-end"
                        >
                            {taxes.length > 0 ? (
                                <SelectBox
                                    dataSource={taxes}
                                    valueExpr="id"
                                    displayExpr={(item: IFWithholdingTax) =>
                                        item
                                            ? `${item.code} · ${item.name}`
                                            : ""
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
                                    dropDownOptions={{
                                        wrapperAttr: {
                                            class: "popup-menu-container",
                                        },
                                    }}
                                />
                            ) : (
                                <TextBox
                                    value={row.withholdingTaxId}
                                    onValueChanged={(e) =>
                                        setWithholdings((prev) =>
                                            prev.map((w) =>
                                                w.key === row.key
                                                    ? {
                                                          ...w,
                                                          withholdingTaxId: String(
                                                              e.value ?? ""
                                                          ),
                                                      }
                                                    : w
                                            )
                                        )
                                    }
                                    placeholder="withholdingTaxId"
                                    stylingMode="filled"
                                    disabled={saving}
                                />
                            )}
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
            </div>

            <ToolbarItem
                widget="dxButton"
                toolbar="bottom"
                location="after"
                options={{ text: "Cancelar", onClick: onClose, disabled: saving }}
            />
            <ToolbarItem toolbar="bottom" location="after">
                <Button
                    text={saving ? "Guardando…" : "Registrar pago"}
                    type="default"
                    stylingMode="contained"
                    disabled={saving}
                    onClick={() => void handleSubmit()}
                    className="!bg-focus-300 !text-variant !rounded-dx"
                />
            </ToolbarItem>
        </Popup>
    );
}
