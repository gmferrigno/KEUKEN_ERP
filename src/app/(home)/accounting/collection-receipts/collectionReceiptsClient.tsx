"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { NumberBox } from "devextreme-react/number-box";
import { TextBox } from "devextreme-react/text-box";
import CustomStore from "devextreme/data/custom_store";
import notify from "devextreme/ui/notify";
import { canDo, PERMISSIONS_CONSTANTS } from "@repo/access";
import { GenericSectionCard } from "@repo/custom-components";
import { Button, SelectBox } from "@repo/devextreme";
import {
    IFAccountingPaymentMethod,
    IFCollectionReceiptCreate,
    IFDocument,
    IBDocumentsListParams,
} from "@repo/api-contracts/erp";
import { useAuth } from "@/contexts/AuthContext";
import { accountingPaymentMethodsService } from "@repo/erp-services/accountant/accountingPaymentMethods.service";
import { treasuryService } from "@repo/erp-services/accountant/treasury.service";
import { documentsService } from "@repo/erp-services/documents.service";
import { customersService } from "@repo/erp-services/partners/customers.service";
import {
    extractReceiptId,
    formatMoney,
    mapError,
    sumLineAmounts,
} from "./lib/collectionReceiptFields";

type LineDraft = {
    key: string;
    documentId: string;
    amount: number | null;
    label: string;
};

const newKey = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const emptyLine = (): LineDraft => ({
    key: newKey(),
    documentId: "",
    amount: null,
    label: "",
});

function documentLabel(doc: IFDocument): string {
    const num = doc.documentNumber || doc.id.slice(0, 8);
    const total = formatMoney(doc.totalPayable);
    const status = doc.status || "";
    return `${num} · ${total}${status ? ` · ${status}` : ""}`;
}

const CollectionReceiptsClient = () => {
    const { token, currentCompany, permissions, isSuperAdmin } = useAuth();

    const [paymentMethods, setPaymentMethods] = useState<IFAccountingPaymentMethod[]>(
        []
    );
    const [customerId, setCustomerId] = useState<string | null>(null);
    const [paymentMethodId, setPaymentMethodId] = useState("");
    const [reference, setReference] = useState("");
    const [lines, setLines] = useState<LineDraft[]>([emptyLine()]);
    const [saving, setSaving] = useState(false);
    const [acting, setActing] = useState(false);
    const [draftReceiptId, setDraftReceiptId] = useState<string | null>(null);

    const canView = useMemo(() => {
        if (isSuperAdmin) return true;
        return permissions ? canDo("view", ["cashRegisters"], permissions) : false;
    }, [permissions, isSuperAdmin]);

    const canModify = useMemo(() => {
        if (isSuperAdmin) return true;
        return permissions
            ? canDo("modify", PERMISSIONS_CONSTANTS.modifyCashRegisters, permissions)
            : false;
    }, [permissions, isSuperAdmin]);

    useEffect(() => {
        if (!token || !currentCompany?.id) return;
        accountingPaymentMethodsService
            .getAll({ activeOnly: true }, token, currentCompany.id)
            .then((res) => setPaymentMethods(res.items || []))
            .catch(() => setPaymentMethods([]));
    }, [token, currentCompany?.id]);

    const customersStore = useMemo(
        () =>
            new CustomStore({
                key: "id",
                load: async (opts: any) => {
                    if (!token || !currentCompany?.id) {
                        return { data: [], totalCount: 0 };
                    }
                    const res = await customersService.getOptions(
                        {
                            q: opts.searchValue,
                            limit: 50,
                            offset: opts.skip || 0,
                            companyId: currentCompany.id,
                        },
                        token
                    );
                    return {
                        data: res.items,
                        totalCount: res.metadata.totalItems,
                    };
                },
                byKey: async (key: string) => ({ id: key, label: key }),
            }),
        [token, currentCompany?.id]
    );

    const documentsStore = useMemo(
        () =>
            new CustomStore({
                key: "id",
                load: async (opts: any) => {
                    if (!token || !currentCompany?.id || !customerId) {
                        return { data: [], totalCount: 0 };
                    }
                    const params: IBDocumentsListParams = {
                        company_id: currentCompany.id,
                        customer_id: customerId,
                        limit: opts.take || 50,
                        offset: opts.skip || 0,
                    };
                    if (opts.searchValue) {
                        params.document_number = String(opts.searchValue);
                    }
                    const res = await documentsService.getAll(
                        params,
                        token,
                        currentCompany.id
                    );
                    return {
                        data: res.items || [],
                        totalCount: res.metadata.totalItems,
                    };
                },
                byKey: async (key: string) => {
                    if (!key) return { id: key, documentNumber: key };
                    return { id: key, documentNumber: key };
                },
            }),
        [token, currentCompany?.id, customerId]
    );

    const linesTotal = useMemo(() => sumLineAmounts(lines), [lines]);
    const formLocked = Boolean(draftReceiptId) || saving || !canModify;

    const resetForm = useCallback(() => {
        setCustomerId(null);
        setPaymentMethodId("");
        setReference("");
        setLines([emptyLine()]);
        setDraftReceiptId(null);
    }, []);

    const updateLine = useCallback((key: string, patch: Partial<LineDraft>) => {
        setLines((prev) =>
            prev.map((line) => (line.key === key ? { ...line, ...patch } : line))
        );
    }, []);

    const handleCreate = useCallback(async () => {
        if (!token || !currentCompany?.id) return;
        if (!customerId) {
            notify("Seleccioná un cliente", "warning", 2500);
            return;
        }
        if (!paymentMethodId) {
            notify("Seleccioná un medio de pago", "warning", 2500);
            return;
        }
        const validLines = lines.filter(
            (l) => l.documentId && l.amount != null && l.amount > 0
        );
        if (!validLines.length) {
            notify("Agregá al menos una línea con comprobante y monto", "warning", 3000);
            return;
        }

        const payload: IFCollectionReceiptCreate = {
            customerId,
            paymentMethodId,
            reference: reference.trim() || null,
            lines: validLines.map((l) => ({
                documentId: l.documentId,
                amount: Number(l.amount),
            })),
        };

        setSaving(true);
        try {
            const res = await treasuryService.createCollectionReceipt(
                payload,
                token,
                currentCompany.id
            );
            const id = extractReceiptId(res);
            if (!id) {
                notify(
                    "El recibo se creó pero no se pudo leer el id. No podrás autorizarlo desde acá.",
                    "warning",
                    5000
                );
                return;
            }
            setDraftReceiptId(id);
            notify("Recibo creado en borrador", "success", 2500);
        } catch (error) {
            notify(mapError(error, "No se pudo crear el recibo"), "error", 4000);
        } finally {
            setSaving(false);
        }
    }, [
        token,
        currentCompany?.id,
        customerId,
        paymentMethodId,
        reference,
        lines,
    ]);

    const handleAuthorize = useCallback(async () => {
        if (!token || !currentCompany?.id || !draftReceiptId) return;
        setActing(true);
        try {
            await treasuryService.authorizeCollectionReceipt(
                draftReceiptId,
                token,
                currentCompany.id
            );
            notify("Recibo autorizado", "success", 2500);
            resetForm();
        } catch (error) {
            notify(mapError(error, "No se pudo autorizar el recibo"), "error", 4000);
        } finally {
            setActing(false);
        }
    }, [token, currentCompany?.id, draftReceiptId, resetForm]);

    const handleCancel = useCallback(async () => {
        if (!token || !currentCompany?.id || !draftReceiptId) return;
        setActing(true);
        try {
            await treasuryService.cancelCollectionReceipt(
                draftReceiptId,
                token,
                currentCompany.id
            );
            notify("Recibo cancelado", "success", 2500);
            resetForm();
        } catch (error) {
            notify(mapError(error, "No se pudo cancelar el recibo"), "error", 4000);
        } finally {
            setActing(false);
        }
    }, [token, currentCompany?.id, draftReceiptId, resetForm]);

    if (permissions && !canView) {
        return (
            <div className="flex items-center justify-center h-full text-sm text-main/60">
                No tenés permiso para ver recibos de cobro.
            </div>
        );
    }

    return (
        <div className="flex flex-col w-full h-full overflow-auto gap-3">
            <GenericSectionCard
                variant="subtle"
                title="Alta de recibo"
                className="shrink-0 !border-variant/20"
                bodyClassName="flex flex-col gap-3 !border-variant/20"
            >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <div className="flex flex-col gap-1">
                        <label className="text-xs text-main/60">Cliente</label>
                        <SelectBox
                            dataSource={customersStore}
                            valueExpr="id"
                            displayExpr="label"
                            value={customerId}
                            searchEnabled
                            showClearButton
                            stylingMode="filled"
                            disabled={formLocked}
                            placeholder="Buscar cliente..."
                            dropDownOptions={{
                                wrapperAttr: { class: "popup-menu-container" },
                            }}
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setCustomerId(e.value || null);
                                setLines([emptyLine()]);
                            }}
                            width="100%"
                        />
                    </div>
                    <div className="flex flex-col gap-1">
                        <label className="text-xs text-main/60">Medio de pago</label>
                        <SelectBox
                            dataSource={paymentMethods}
                            valueExpr="id"
                            displayExpr={(item: IFAccountingPaymentMethod) =>
                                item ? `${item.code} · ${item.name}` : ""
                            }
                            value={paymentMethodId || null}
                            searchEnabled
                            stylingMode="filled"
                            disabled={formLocked || !paymentMethods.length}
                            placeholder="Seleccionar..."
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setPaymentMethodId(e.value ? String(e.value) : "");
                            }}
                            width="100%"
                        />
                    </div>
                    <div className="flex flex-col gap-1 md:col-span-2">
                        <label className="text-xs text-main/60">Referencia</label>
                        <TextBox
                            value={reference}
                            stylingMode="filled"
                            disabled={formLocked}
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setReference(String(e.value ?? ""));
                            }}
                            placeholder="Opcional"
                        />
                    </div>
                </div>

                <div className="border-t border-variant/20 pt-3 flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                        <p className="text-xs text-main/60 m-0">
                            Líneas
                        </p>
                        <Button
                            text="Agregar línea"
                            icon="plus"
                            stylingMode="outlined"
                            disabled={formLocked || !customerId}
                            onClick={() => setLines((prev) => [...prev, emptyLine()])}
                        />
                    </div>

                    {lines.map((line, index) => (
                        <div
                            key={line.key}
                            className="grid grid-cols-1 md:grid-cols-[1fr_160px_auto] gap-2 items-end"
                        >
                            <div className="flex flex-col gap-1 min-w-0">
                                <label className="text-[11px] text-main/60">
                                    Comprobante {index + 1}
                                </label>
                                <SelectBox
                                    dataSource={documentsStore}
                                    valueExpr="id"
                                    displayExpr={(doc: IFDocument) =>
                                        doc
                                            ? line.label || documentLabel(doc)
                                            : ""
                                    }
                                    value={line.documentId || null}
                                    searchEnabled
                                    showClearButton
                                    stylingMode="filled"
                                    disabled={formLocked || !customerId}
                                    placeholder={
                                        customerId
                                            ? "Buscar comprobante..."
                                            : "Elegí cliente primero"
                                    }
                                    dropDownOptions={{
                                        wrapperAttr: { class: "popup-menu-container" },
                                    }}
                                    onValueChanged={(e) => {
                                        if (!e.event) return;
                                        const doc = e.component?.option?.(
                                            "selectedItem"
                                        ) as IFDocument | null;
                                        updateLine(line.key, {
                                            documentId: e.value
                                                ? String(e.value)
                                                : "",
                                            label: doc ? documentLabel(doc) : "",
                                            amount:
                                                doc?.totalPayable != null
                                                    ? Number(doc.totalPayable)
                                                    : line.amount,
                                        });
                                    }}
                                    width="100%"
                                />
                            </div>
                            <div className="flex flex-col gap-1">
                                <label className="text-[11px] text-main/60">Monto</label>
                                <NumberBox
                                    value={line.amount ?? undefined}
                                    min={0}
                                    stylingMode="filled"
                                    disabled={formLocked}
                                    onValueChanged={(e) => {
                                        if (!e.event) return;
                                        updateLine(line.key, {
                                            amount:
                                                e.value != null && Number(e.value) > 0
                                                    ? Number(e.value)
                                                    : null,
                                        });
                                    }}
                                    width="100%"
                                />
                            </div>
                            <Button
                                icon="trash"
                                stylingMode="text"
                                disabled={formLocked || lines.length <= 1}
                                onClick={() =>
                                    setLines((prev) =>
                                        prev.filter((l) => l.key !== line.key)
                                    )
                                }
                            />
                        </div>
                    ))}

                    <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-sm text-main/70">
                            Total líneas:{" "}
                            <span className="font-semibold text-main">
                                {formatMoney(linesTotal)}
                            </span>
                        </span>
                        <Button
                            text={saving ? "Creando…" : "Crear borrador"}
                            type="default"
                            stylingMode="contained"
                            disabled={formLocked}
                            onClick={() => void handleCreate()}
                            className="!bg-focus-300 !text-variant"
                        />
                    </div>
                </div>
            </GenericSectionCard>

            {draftReceiptId && (
                <GenericSectionCard
                    title="Borrador pendiente"
                    className="shrink-0 !border-variant/20"
                    bodyClassName="flex flex-col gap-3 !border-variant/20"
                >
                    <p className="text-sm text-main m-0">
                        Recibo{" "}
                        <span className="font-mono text-xs">{draftReceiptId}</span>
                    </p>
                    <p className="text-xs text-main/60 m-0">
                        Autorizá para aplicar el cobro, o cancelá el borrador. No hay
                        listado para volver después.
                    </p>
                    <div className="flex flex-wrap justify-end gap-2">
                        <Button
                            text={acting ? "Cancelando…" : "Cancelar recibo"}
                            type="danger"
                            stylingMode="outlined"
                            disabled={acting || !canModify}
                            onClick={() => void handleCancel()}
                        />
                        <Button
                            text={acting ? "Autorizando…" : "Autorizar"}
                            type="default"
                            stylingMode="contained"
                            disabled={acting || !canModify}
                            onClick={() => void handleAuthorize()}
                            className="!bg-focus-300 !text-variant"
                        />
                    </div>
                </GenericSectionCard>
            )}
        </div>
    );
};

export default CollectionReceiptsClient;
