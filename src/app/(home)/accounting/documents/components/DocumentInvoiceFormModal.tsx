"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Popup } from "devextreme-react/popup";
import { TextBox } from "devextreme-react/text-box";
import DateBox from "devextreme-react/date-box";
import { NumberBox } from "devextreme-react/number-box";
import { CheckBox } from "devextreme-react/check-box";
import notify from "devextreme/ui/notify";
import {
    GenericCardSkeleton,
    GenericSectionCard,
} from "@repo/custom-components";
import { Button, SelectBox } from "@repo/devextreme";
import {
    IFCodelistEntry,
    IFDocumentFull,
    IFDocumentLineWrite,
    IFDocumentWrite,
    IFOptionItem,
    IFSaleOrderDetail,
    IFSaleOrderLine,
} from "@repo/api-contracts/erp";
import { documentsService } from "@repo/erp-services/documents.service";
import { codelistsService } from "@repo/erp-services/codelists.service";
import { saleOrdersService } from "@repo/erp-services/priceLists/saleOrders.service";
import { providerService } from "@repo/erp-services/location_services/provider.service";
import { paymentTermsService } from "@repo/erp-services/payments_services/paymentTerms.service";
import { parseDocumentError } from "@repo/erp-services/errors/documents.errors";
import { useAuth } from "@/contexts/AuthContext";
import {
    asNumber,
    asString,
    pickField,
} from "../../documentDetail/lib/recordFields";

type TMode = "create" | "edit";

interface LineDraft {
    key: string;
    lineNumber: number;
    description: string;
    quantity: number;
    unitCode: string;
    unitPrice: number;
    lineExtensionAmount: number;
    itemId?: string | null;
    saleOrderLineId?: string | null;
    sourceDocumentLineId?: string | null;
    selected: boolean;
}

interface DocumentInvoiceFormModalProps {
    isOpen: boolean;
    mode: TMode;
    /** Create: pedido desde el cual nace la factura. */
    saleOrderId?: string | null;
    /** Solo en edit: id del borrador. */
    documentId?: string | null;
    onClose: () => void;
    onSuccess: (documentId: string) => void;
}

const INVOICE_TYPE_CODE = 380;

const todayIso = () => new Date().toISOString().slice(0, 10);

function mapSaleOrderLines(
    lines: IFSaleOrderLine[],
    defaultUnit: string
): LineDraft[] {
    return lines.map((line, index) => {
        const qty = Number(line.productUomQty) || 0;
        const price = Number(line.priceUnit) || 0;
        return {
            key: line.id,
            lineNumber: index + 1,
            description: line.name || line.itemSku || line.id,
            quantity: qty,
            unitCode: defaultUnit,
            unitPrice: price,
            lineExtensionAmount: Number(line.priceSubtotal) || qty * price,
            itemId: line.itemId,
            saleOrderLineId: line.id,
            sourceDocumentLineId: null,
            selected: qty > 0,
        };
    });
}

function mapFullToLineDrafts(
    detail: IFDocumentFull,
    defaultUnit: string
): LineDraft[] {
    return (detail.lines || []).map((line, index) => {
        const qty = asNumber(pickField(line, "quantity", "qty")) ?? 0;
        const price =
            asNumber(pickField(line, "unit_price", "unitPrice", "list_price")) ?? 0;
        const lineId = asString(pickField(line, "id"), `line-${index}`);
        return {
            key: lineId,
            lineNumber:
                asNumber(pickField(line, "line_number", "lineNumber")) ?? index + 1,
            description: asString(
                pickField(line, "description", "item_name", "itemName"),
                lineId
            ),
            quantity: qty,
            unitCode: asString(
                pickField(line, "unit_code", "unitCode"),
                defaultUnit
            ),
            unitPrice: price,
            lineExtensionAmount:
                asNumber(
                    pickField(line, "line_extension_amount", "lineExtensionAmount")
                ) ?? qty * price,
            itemId: asString(pickField(line, "item_id", "itemId"), "") || null,
            saleOrderLineId:
                asString(pickField(line, "sale_order_line_id", "saleOrderLineId"), "") ||
                null,
            sourceDocumentLineId: null,
            selected: true,
        };
    });
}

export default function DocumentInvoiceFormModal({
    isOpen,
    mode,
    saleOrderId = null,
    documentId,
    onClose,
    onSuccess,
}: DocumentInvoiceFormModalProps) {
    const { token, currentCompany } = useAuth();
    const [saving, setSaving] = useState(false);
    const [loadingSource, setLoadingSource] = useState(false);
    const [catalogsReady, setCatalogsReady] = useState(false);

    const [unitCodes, setUnitCodes] = useState<IFCodelistEntry[]>([]);
    const [idTypes, setIdTypes] = useState<IFCodelistEntry[]>([]);
    const [suppliers, setSuppliers] = useState<IFOptionItem[]>([]);
    const [paymentTerms, setPaymentTerms] = useState<IFOptionItem[]>([]);

    const [saleOrderDetail, setSaleOrderDetail] = useState<IFSaleOrderDetail | null>(
        null
    );

    const [documentNumber, setDocumentNumber] = useState("");
    const [issueDate, setIssueDate] = useState(todayIso());
    const [currencyCode, setCurrencyCode] = useState("ARS");
    const [customerId, setCustomerId] = useState<string | null>(null);
    const [customerAddressId, setCustomerAddressId] = useState<string | null>(null);
    const [supplierId, setSupplierId] = useState<string | null>(null);
    const [paymentTermId, setPaymentTermId] = useState<string | null>(null);
    const [buyerIdType, setBuyerIdType] = useState<string | null>(null);
    const [fulfillmentMode, setFulfillmentMode] = useState<
        "direct_invoice" | "from_remito" | "prepaid"
    >("direct_invoice");
    const [expandSchedule, setExpandSchedule] = useState(true);
    const [lines, setLines] = useState<LineDraft[]>([]);

    const defaultUnit = unitCodes[0]?.code || "C62";

    const resetCreate = useCallback(() => {
        setSaleOrderDetail(null);
        setDocumentNumber(`FAC-${Date.now().toString().slice(-8)}`);
        setIssueDate(todayIso());
        setCurrencyCode("ARS");
        setCustomerId(null);
        setCustomerAddressId(null);
        setSupplierId(null);
        setPaymentTermId(null);
        setBuyerIdType(null);
        setFulfillmentMode("direct_invoice");
        setExpandSchedule(true);
        setLines([]);
    }, []);

    useEffect(() => {
        if (!isOpen || !token || !currentCompany?.id) return;
        let cancelled = false;
        setCatalogsReady(false);

        Promise.all([
            codelistsService.getUnitCodes(token, currentCompany.id),
            codelistsService.getIdTypes(token, currentCompany.id),
            providerService.getOptions(
                { companyId: currentCompany.id, limit: 200, active: true },
                token
            ),
            paymentTermsService.getOptions(
                { companyId: currentCompany.id, limit: 100 },
                token
            ),
        ])
            .then(([units, ids, suppliersRes, termsRes]) => {
                if (cancelled) return;
                setUnitCodes(Array.isArray(units) ? units : []);
                setIdTypes(Array.isArray(ids) ? ids : []);
                setSuppliers(suppliersRes.items || []);
                setPaymentTerms(termsRes.items || []);
            })
            .catch((error) => {
                if (cancelled) return;
                notify(
                    parseDocumentError(error, "No se pudieron cargar catálogos").message,
                    "error",
                    4000
                );
            })
            .finally(() => {
                if (!cancelled) setCatalogsReady(true);
            });

        return () => {
            cancelled = true;
        };
    }, [isOpen, token, currentCompany?.id]);

    useEffect(() => {
        if (!isOpen || mode !== "create") return;
        resetCreate();
    }, [isOpen, mode, saleOrderId, resetCreate]);

    useEffect(() => {
        if (!isOpen || mode !== "edit" || !documentId || !token) return;

        let cancelled = false;
        setLoadingSource(true);
        documentsService
            .getFullById(documentId, token, currentCompany?.id)
            .then((full) => {
                if (cancelled) return;
                const header = full.header;
                setDocumentNumber(
                    asString(pickField(header, "document_number", "documentNumber"), "")
                );
                setIssueDate(
                    asString(pickField(header, "issue_date", "issueDate"), todayIso()).slice(
                        0,
                        10
                    )
                );
                setCurrencyCode(
                    asString(pickField(header, "currency_code", "currencyCode"), "ARS")
                );
                setCustomerId(
                    asString(pickField(header, "customer_id", "customerId"), "") || null
                );
                setCustomerAddressId(
                    asString(
                        pickField(header, "customer_address_id", "customerAddressId"),
                        ""
                    ) || null
                );
                setPaymentTermId(
                    asString(
                        pickField(header, "header_payment_term_id", "headerPaymentTermId"),
                        ""
                    ) || null
                );
                const modeValue = asString(
                    pickField(header, "fulfillment_mode", "fulfillmentMode"),
                    "direct_invoice"
                );
                setFulfillmentMode(
                    modeValue === "from_remito" || modeValue === "prepaid"
                        ? modeValue
                        : "direct_invoice"
                );
                setExpandSchedule(false);
                const drafts = mapFullToLineDrafts(full, defaultUnit);
                setLines(drafts);
                const firstSupplier = drafts
                    .map((l) =>
                        asString(
                            pickField(
                                full.lines.find(
                                    (row) =>
                                        asString(pickField(row, "id"), "") === l.key
                                ) || {},
                                "supplier_id",
                                "supplierId"
                            ),
                            ""
                        )
                    )
                    .find(Boolean);
                setSupplierId(firstSupplier || null);
            })
            .catch((error) => {
                notify(
                    parseDocumentError(error, "No se pudo cargar el borrador").message,
                    "error",
                    4000
                );
                onClose();
            })
            .finally(() => {
                if (!cancelled) setLoadingSource(false);
            });

        return () => {
            cancelled = true;
        };
    }, [isOpen, mode, documentId, token, currentCompany?.id, defaultUnit, onClose]);

    /** Create: hidrata líneas/cliente desde el pedido que disparó la acción. */
    useEffect(() => {
        if (!isOpen || mode !== "create" || !token || !catalogsReady) return;

        if (!saleOrderId) {
            notify("Falta el pedido de origen para crear la factura", "error", 3500);
            onClose();
            return;
        }

        let cancelled = false;
        setLoadingSource(true);

        saleOrdersService
            .getFullById(saleOrderId, token, currentCompany?.id)
            .then((detail) => {
                if (cancelled) return;
                setSaleOrderDetail(detail);
                setCustomerId(detail.customerId);
                setCustomerAddressId(detail.customerAddressId || null);
                setCurrencyCode(detail.currencyIsoCode || "ARS");
                setFulfillmentMode("direct_invoice");
                setLines(mapSaleOrderLines(detail.lines || [], defaultUnit));
            })
            .catch((error) => {
                if (cancelled) return;
                notify(
                    parseDocumentError(error, "No se pudo cargar el pedido").message,
                    "error",
                    4000
                );
                onClose();
            })
            .finally(() => {
                if (!cancelled) setLoadingSource(false);
            });

        return () => {
            cancelled = true;
        };
    }, [
        isOpen,
        mode,
        saleOrderId,
        token,
        currentCompany?.id,
        catalogsReady,
        defaultUnit,
        onClose,
    ]);

    const selectedLines = useMemo(
        () => lines.filter((line) => line.selected && line.quantity > 0),
        [lines]
    );

    const updateLine = (key: string, patch: Partial<LineDraft>) => {
        setLines((prev) =>
            prev.map((line) => {
                if (line.key !== key) return line;
                const next = { ...line, ...patch };
                if (patch.quantity != null || patch.unitPrice != null) {
                    next.lineExtensionAmount = next.quantity * next.unitPrice;
                }
                return next;
            })
        );
    };

    const buildPayload = (): IFDocumentWrite | null => {
        if (!supplierId) {
            notify("Seleccioná un proveedor de línea", "warning", 3000);
            return null;
        }
        if (!customerId) {
            notify("Falta el cliente del comprobante", "warning", 3000);
            return null;
        }
        if (!documentNumber.trim()) {
            notify("Ingresá el número de documento", "warning", 3000);
            return null;
        }
        if (selectedLines.length === 0) {
            notify("Seleccioná al menos una línea con cantidad", "warning", 3000);
            return null;
        }

        const writeLines: IFDocumentLineWrite[] = selectedLines.map((line, index) => ({
            lineNumber: index + 1,
            itemId: line.itemId,
            supplierId,
            description: line.description,
            quantity: line.quantity,
            unitCode: line.unitCode || defaultUnit,
            unitPrice: line.unitPrice,
            listPrice: line.unitPrice,
            lineExtensionAmount: line.lineExtensionAmount,
            saleOrderLineId: line.saleOrderLineId,
        }));

        return {
            companyId: currentCompany?.id ?? null,
            unDocumentTypeCode: INVOICE_TYPE_CODE,
            documentNumber: documentNumber.trim(),
            issueDate,
            currencyCode,
            fulfillmentMode,
            allowInvoiceBeforeDelivery: fulfillmentMode === "prepaid",
            customerId,
            customerAddressId,
            headerPaymentTermId: paymentTermId,
            additionalData: buyerIdType ? { buyer_id_type: buyerIdType } : null,
            lines: writeLines,
        };
    };

    const handleSubmit = async () => {
        if (!token || saving) return;
        const payload = buildPayload();
        if (!payload) return;

        setSaving(true);
        try {
            let result: IFDocumentFull;
            if (mode === "edit" && documentId) {
                result = await documentsService.update(documentId, payload, token);
            } else {
                result = await documentsService.create(payload, token);

                const createdId = asString(pickField(result.header, "id"), "");
                const createdLines = result.lines || [];
                const links = selectedLines
                    .map((line, index) => {
                        const docLineId = asString(
                            pickField(createdLines[index], "id"),
                            ""
                        );
                        if (!docLineId) return null;
                        if (!line.saleOrderLineId && !line.sourceDocumentLineId) {
                            return null;
                        }
                        return {
                            documentLineId: docLineId,
                            quantity: line.quantity,
                            saleOrderLineId: line.saleOrderLineId,
                            sourceDocumentLineId: line.sourceDocumentLineId,
                            lineNumber: index + 1,
                        };
                    })
                    .filter((link): link is NonNullable<typeof link> => Boolean(link));

                if (createdId && links.length > 0) {
                    result = await documentsService.addSourceLinks(
                        createdId,
                        {
                            companyId: currentCompany?.id ?? null,
                            links,
                        },
                        token
                    );
                }
            }

            const resultId = asString(
                pickField(result.header, "id"),
                documentId || ""
            );

            if (mode === "create" && expandSchedule && resultId && customerId) {
                try {
                    await documentsService.expandPaymentSchedule(
                        resultId,
                        token,
                        currentCompany?.id
                    );
                } catch (error) {
                    notify(
                        parseDocumentError(
                            error,
                            "La factura se creó, pero no se pudo generar el plan de cuotas"
                        ).message,
                        "warning",
                        4500
                    );
                }
            }

            notify(
                mode === "edit" ? "Borrador actualizado" : "Factura creada en borrador",
                "success",
                3000
            );
            onSuccess(resultId);
        } catch (error) {
            notify(
                parseDocumentError(
                    error,
                    mode === "edit"
                        ? "No se pudo actualizar el borrador"
                        : "No se pudo crear la factura"
                ).message,
                "error",
                4500
            );
        } finally {
            setSaving(false);
        }
    };

    const title =
        mode === "edit"
            ? "Editar borrador de factura"
            : saleOrderDetail
              ? `Factura · ${saleOrderDetail.name}`
              : "Nueva factura";

    return (
        <Popup
            visible={isOpen}
            onHiding={onClose}
            dragEnabled={false}
            showCloseButton={!saving}
            title={title}
            width={860}
            height="auto"
            maxHeight="80vh"
        >
            <div className="flex flex-col gap-3 p-1 max-h-[calc(80vh-3.5rem)] overflow-y-auto custom-scrollbar min-h-0">
                <div className="flex flex-col gap-3 flex-1 min-h-0 overflow-hidden">
                        {!catalogsReady || loadingSource ? (
                            <>
                                <GenericCardSkeleton
                                    title="Datos del documento"
                                    rows={3}
                                    className="shrink-0 !border-variant/20"
                                    bodyClassName="!border-variant/20"
                                />
                                <GenericCardSkeleton
                                    title="Líneas"
                                    rows={4}
                                    className="shrink-0 !border-variant/20"
                                    bodyClassName="!border-variant/20"
                                />
                            </>
                        ) : (
                            <>
                                <GenericSectionCard
                                    title="Datos del documento"
                                    className="shrink-0 !border-variant/20"
                                    bodyClassName="grid grid-cols-1 md:grid-cols-3 gap-2 !border-variant/20"
                                >
                                    <TextBox
                                        value={documentNumber}
                                        onValueChanged={(e) =>
                                            setDocumentNumber(String(e.value ?? ""))
                                        }
                                        placeholder="Número de documento"
                                        stylingMode="filled"
                                        className="!rounded-dx"
                                    />
                                    <DateBox
                                        type="date"
                                        value={issueDate}
                                        onValueChanged={(e) =>
                                            setIssueDate(
                                                e.value
                                                    ? new Date(e.value)
                                                        .toISOString()
                                                        .slice(0, 10)
                                                    : todayIso()
                                            )
                                        }
                                        displayFormat="dd/MM/yyyy"
                                        stylingMode="filled"
                                        className="!rounded-dx"
                                    />
                                    <TextBox
                                        value={currencyCode}
                                        onValueChanged={(e) =>
                                            setCurrencyCode(
                                                String(e.value ?? "ARS").toUpperCase()
                                            )
                                        }
                                        placeholder="Moneda"
                                        stylingMode="filled"
                                        className="!rounded-dx"
                                    />
                                    <SelectBox
                                        dataSource={suppliers}
                                        valueExpr="id"
                                        displayExpr="label"
                                        value={supplierId}
                                        onValueChanged={(e) => {
                                            if (!e.event) return;
                                            setSupplierId(e.value || null);
                                        }}
                                        placeholder="Proveedor de línea *"
                                        searchEnabled
                                        width="100%"
                                    />
                                    <SelectBox
                                        dataSource={paymentTerms}
                                        valueExpr="id"
                                        displayExpr="label"
                                        value={paymentTermId}
                                        onValueChanged={(e) => {
                                            if (!e.event) return;
                                            setPaymentTermId(e.value || null);
                                        }}
                                        placeholder="Término de pago"
                                        searchEnabled
                                        showClearButton
                                        width="100%"
                                    />
                                    <SelectBox
                                        dataSource={idTypes}
                                        valueExpr="code"
                                        displayExpr="name"
                                        value={buyerIdType}
                                        onValueChanged={(e) => {
                                            if (!e.event) return;
                                            setBuyerIdType(e.value || null);
                                        }}
                                        placeholder="Tipo ID comprador (codelist)"
                                        searchEnabled
                                        showClearButton
                                        width="100%"
                                    />
                                    {mode === "create" && (
                                        <SelectBox
                                            dataSource={[
                                                {
                                                    id: "direct_invoice",
                                                    name: "Factura directa",
                                                },
                                                {
                                                    id: "prepaid",
                                                    name: "Prepaid (antes de entrega)",
                                                },
                                            ]}
                                            valueExpr="id"
                                            displayExpr="name"
                                            value={
                                                fulfillmentMode === "prepaid"
                                                    ? "prepaid"
                                                    : "direct_invoice"
                                            }
                                            onValueChanged={(e) => {
                                                if (!e.event) return;
                                                setFulfillmentMode(
                                                    e.value === "prepaid"
                                                        ? "prepaid"
                                                        : "direct_invoice"
                                                );
                                            }}
                                            width="100%"
                                        />
                                    )}
                                    {mode === "create" && (
                                        <div className="flex items-center">
                                            <CheckBox
                                                text="Generar plan de cuotas al crear"
                                                value={expandSchedule}
                                                onValueChanged={(e) =>
                                                    setExpandSchedule(Boolean(e.value))
                                                }
                                            />
                                        </div>
                                    )}
                                </GenericSectionCard>

                                <GenericSectionCard
                                    title="Líneas"
                                    className="shrink-0 !border-variant/20"
                                    bodyClassName="flex flex-col gap-0 !border-variant/20 !p-0 overflow-hidden"
                                >
                                    <div className="grid grid-cols-[2.5rem_minmax(0,1fr)_5.5rem_6.5rem_6.5rem_6.5rem] gap-0 items-center text-xs font-medium text-main/70 shrink-0 border-b border-variant/20">
                                        <span className="px-2 py-1.5 border-r border-variant/20" />
                                        <span className="px-2 py-1.5 border-r border-variant/20">
                                            Descripción
                                        </span>
                                        <span className="px-2 py-1.5 text-right border-r border-variant/20">
                                            Cant.
                                        </span>
                                        <span className="px-2 py-1.5 border-r border-variant/20">
                                            UoM
                                        </span>
                                        <span className="px-2 py-1.5 text-right border-r border-variant/20">
                                            Precio
                                        </span>
                                        <span className="px-2 py-1.5 text-right">
                                            Importe
                                        </span>
                                    </div>
                                    <div className="h-[20vh] overflow-y-auto custom-scrollbar flex flex-col gap-0 min-h-0">
                                        {lines.map((line, index) => (
                                            <div
                                                key={line.key}
                                                className={`grid grid-cols-[2.5rem_minmax(0,1fr)_5.5rem_6.5rem_6.5rem_6.5rem] gap-0 items-center border-b border-variant/20 last:border-b-0 ${
                                                    index % 2 === 0
                                                        ? "bg-primary-0"
                                                        : "bg-primary-500"
                                                }`}
                                            >
                                                <div className="px-2 py-1.5 border-r border-variant/20 flex items-center justify-center">
                                                    <CheckBox
                                                        value={line.selected}
                                                        onValueChanged={(e) =>
                                                            updateLine(line.key, {
                                                                selected: Boolean(
                                                                    e.value
                                                                ),
                                                            })
                                                        }
                                                    />
                                                </div>
                                                <div className="px-2 py-1.5 border-r border-variant/20 min-w-0 truncate text-sm text-main leading-snug">
                                                    {line.description}
                                                </div>
                                                <div className="px-2 py-1.5 border-r border-variant/20 min-w-0">
                                                    <NumberBox
                                                        value={line.quantity}
                                                        min={0}
                                                        onValueChanged={(e) =>
                                                            updateLine(line.key, {
                                                                quantity: Number(
                                                                    e.value ?? 0
                                                                ),
                                                            })
                                                        }
                                                        height={30}
                                                        stylingMode="filled"
                                                        width="100%"
                                                        className="!rounded-dx"
                                                        inputAttr={{
                                                            class: "!text-right",
                                                        }}
                                                    />
                                                </div>
                                                <div className="px-2 py-1.5 border-r border-variant/20 min-w-0">
                                                    <SelectBox
                                                        dataSource={unitCodes}
                                                        valueExpr="code"
                                                        displayExpr="name"
                                                        value={line.unitCode}
                                                        onValueChanged={(e) => {
                                                            if (!e.event) return;
                                                            updateLine(line.key, {
                                                                unitCode:
                                                                    e.value ||
                                                                    defaultUnit,
                                                            });
                                                        }}
                                                        height={30}
                                                        width="100%"
                                                    />
                                                </div>
                                                <div className="px-2 py-1.5 border-r border-variant/20 min-w-0">
                                                    <NumberBox
                                                        value={line.unitPrice}
                                                        min={0}
                                                        onValueChanged={(e) =>
                                                            updateLine(line.key, {
                                                                unitPrice: Number(
                                                                    e.value ?? 0
                                                                ),
                                                            })
                                                        }
                                                        height={30}
                                                        stylingMode="filled"
                                                        width="100%"
                                                        className="!rounded-dx"
                                                        inputAttr={{
                                                            class: "!text-right",
                                                        }}
                                                    />
                                                </div>
                                                <div className="px-2 py-1.5 text-right font-mono text-xs tabular-nums text-main/85">
                                                    {line.lineExtensionAmount.toLocaleString(
                                                        "es-AR",
                                                        {
                                                            minimumFractionDigits: 2,
                                                            maximumFractionDigits: 2,
                                                        }
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                        {lines.length === 0 && (
                                            <p className="py-6 text-center text-sm text-main/50 m-0">
                                                Sin líneas para facturar
                                            </p>
                                        )}
                                    </div>
                                </GenericSectionCard>

                                {saleOrderDetail && mode === "create" && (
                                    <p className="text-xs text-main/55 shrink-0">
                                        Pedido {saleOrderDetail.name} · Cliente{" "}
                                        {saleOrderDetail.customerName} · Dirección{" "}
                                        {saleOrderDetail.customerAddressName || "—"}
                                    </p>
                                )}

                                <div className="flex justify-end gap-2 shrink-0 pt-1">
                                    <Button
                                        text="Cancelar"
                                        stylingMode="outlined"
                                        disabled={saving}
                                        onClick={onClose}
                                    />
                                    <Button
                                        text={
                                            saving
                                                ? "Guardando..."
                                                : mode === "edit"
                                                  ? "Guardar borrador"
                                                  : "Crear factura"
                                        }
                                        type="default"
                                        stylingMode="contained"
                                        disabled={saving || selectedLines.length === 0}
                                        className="!bg-focus-300 !text-variant"
                                        onClick={() => void handleSubmit()}
                                    />
                                </div>
                            </>
                        )}
                </div>
            </div>
        </Popup>
    );
}
