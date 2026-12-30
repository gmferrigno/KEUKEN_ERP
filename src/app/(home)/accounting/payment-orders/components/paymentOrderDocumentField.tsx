"use client";

import { useCallback, useMemo, useState } from "react";
import CustomStore from "devextreme/data/custom_store";
import { SelectBox } from "@repo/devextreme";
import { CatalogCreateShell } from "@repo/domain-ui/products/components/fields/catalogCreateShell";
import CatalogDrawerShell from "@repo/domain-ui/products/components/drawers/catalogDrawerShell";
import {
    CATALOG_DRAWER_HOST_CLASS,
} from "@repo/domain-ui/products/components/drawers/constants";
import { Button } from "@repo/devextreme";
import { IFDocument } from "@repo/api-contracts/erp";
import { IBDocumentsListParams } from "@repo/api-contracts/erp";
import { documentsService } from "@repo/erp-services/documents.service";
import { useAuth } from "@/contexts/AuthContext";
import DocumentInvoiceFormModal from "../../documents/components/DocumentInvoiceFormModal";
import { asNumber, formatMoney } from "../lib/paymentOrderFields";

interface Props {
    value: string;
    supplierId: string;
    disabled?: boolean;
    /** Al elegir un comprobante: id + total sugerido. */
    onChange: (documentId: string, suggestedAmount: number | null) => void;
}

function documentLabel(doc: IFDocument): string {
    const num = doc.documentNumber || doc.id.slice(0, 8);
    const total = formatMoney(doc.totalPayable);
    const status = doc.status || "";
    return `${num} · ${total}${status ? ` · ${status}` : ""}`;
}

/** Select de factura del proveedor + HoldButton/drawer para alta rápida. */
export default function PaymentOrderDocumentField({
    value,
    supplierId,
    disabled = false,
    onChange,
}: Props) {
    const { token, currentCompany } = useAuth();
    const [refreshKey, setRefreshKey] = useState(0);
    const [invoiceOpen, setInvoiceOpen] = useState(false);

    const documentsStore = useMemo(
        () =>
            new CustomStore({
                key: "id",
                load: async (opts: any) => {
                    if (!token || !currentCompany?.id || !supplierId) {
                        return { data: [], totalCount: 0 };
                    }
                    const params: IBDocumentsListParams = {
                        company_id: currentCompany.id,
                        supplier_id: supplierId,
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
                    if (!key || !token) return { id: key, documentNumber: key };
                    try {
                        const full = await documentsService.getById(
                            key,
                            token,
                            currentCompany?.id
                        );
                        const id = String(
                            (full.header as any)?.id ?? key
                        );
                        return {
                            id,
                            documentNumber:
                                (full.header as any)?.document_number ||
                                (full.header as any)?.documentNumber ||
                                id.slice(0, 8),
                            totalPayable:
                                (full.header as any)?.total_payable ??
                                (full.header as any)?.totalPayable ??
                                null,
                            status:
                                (full.header as any)?.status ?? "",
                        } as IFDocument;
                    } catch {
                        return { id: key, documentNumber: key } as IFDocument;
                    }
                },
            }),
        // refreshKey fuerza recarga tras alta
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [token, currentCompany?.id, supplierId, refreshKey]
    );

    const handleCreated = useCallback(
        (documentId: string) => {
            setRefreshKey((k) => k + 1);
            onChange(documentId, null);
            setInvoiceOpen(false);
        },
        [onChange]
    );

    return (
        <CatalogCreateShell
            disabled={disabled || !supplierId}
            createTooltip="Crear comprobante"
            drawer={({ open, onOpenChange }) => (
                <>
                    <CatalogDrawerShell
                        open={open && !invoiceOpen}
                        onClose={() => {
                            onOpenChange(false);
                            setInvoiceOpen(false);
                        }}
                        title="Nuevo comprobante"
                        panelWidth={420}
                        hostClassName={CATALOG_DRAWER_HOST_CLASS}
                        footer={
                            <div className="flex justify-end gap-2 w-full">
                                <Button
                                    text="Cerrar"
                                    stylingMode="outlined"
                                    onClick={() => {
                                        onOpenChange(false);
                                        setInvoiceOpen(false);
                                    }}
                                />
                                <Button
                                    text="Abrir alta de factura"
                                    type="default"
                                    stylingMode="contained"
                                    className="!bg-focus-300 !text-variant !rounded-dx"
                                    disabled={!supplierId}
                                    onClick={() => setInvoiceOpen(true)}
                                />
                            </div>
                        }
                    >
                        <div className="flex flex-col gap-3 text-sm text-main p-1">
                            <p className="m-0 text-main/80">
                                Vas a crear un comprobante para imputarlo como
                                línea de la orden de pago
                                {supplierId
                                    ? " del proveedor seleccionado"
                                    : ""}
                                .
                            </p>
                            <p className="m-0 text-xs text-main/55">
                                Al guardar la factura, se selecciona sola en
                                esta línea.
                            </p>
                            {!supplierId && (
                                <p className="m-0 text-xs text-error">
                                    Primero elegí un proveedor en la cabecera.
                                </p>
                            )}
                        </div>
                    </CatalogDrawerShell>

                    <DocumentInvoiceFormModal
                        isOpen={invoiceOpen}
                        mode="create"
                        onClose={() => setInvoiceOpen(false)}
                        onSuccess={(documentId) => {
                            handleCreated(documentId);
                            onOpenChange(false);
                        }}
                    />
                </>
            )}
        >
            <SelectBox
                dataSource={documentsStore}
                valueExpr="id"
                displayExpr={(item: IFDocument) =>
                    item ? documentLabel(item) : ""
                }
                value={value || null}
                onValueChanged={(e) => {
                    if (!e.event) return;
                    const id = e.value ? String(e.value) : "";
                    const item = e.component?.option("selectedItem") as
                        | IFDocument
                        | undefined;
                    const suggested = item
                        ? asNumber(item.totalPayable)
                        : null;
                    onChange(id, suggested);
                }}
                searchEnabled
                showClearButton
                stylingMode="filled"
                disabled={disabled || !supplierId}
                placeholder={
                    supplierId
                        ? "Seleccionar factura..."
                        : "Elegí proveedor primero"
                }
                dropDownOptions={{
                    wrapperAttr: { class: "popup-menu-container" },
                }}
                width="100%"
            />
        </CatalogCreateShell>
    );
}
