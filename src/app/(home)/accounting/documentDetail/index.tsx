"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import notify from "devextreme/ui/notify";
import { GenericTabs, type ITabItem } from "@repo/custom-components";
import { Button, type IGenericDataGridColumn } from "@repo/devextreme";
import {
    IFCodelistDocumentType,
    IFDocument,
    IFDocumentFull,
} from "@repo/api-contracts/erp";
import { documentsService } from "@repo/erp-services/documents.service";
import { codelistsService } from "@repo/erp-services/codelists.service";
import GenericEmpty from "@/components/GenericEmpty";
import SectionHeader from "@/app/(home)/components/section/sectionHeader";
import { getDocumentStatusLabel } from "@/app/lib/constants/document.constants";
import { canDo } from "@repo/access";
import { useAuth } from "@/contexts/AuthContext";
import DocumentInvoiceFormModal from "../documents/components/DocumentInvoiceFormModal";
import DocumentDetailHeader from "./components/DocumentDetailHeader";
import DocumentDetailSearch, {
    type DocumentSearchOption,
} from "./components/DocumentDetailSearch";
import DocumentLifecycleActions from "./components/DocumentLifecycleActions";
import DocumentPaymentModal from "./components/DocumentPaymentModal";
import DocumentRecalculatePerceptionsModal from "./components/DocumentRecalculatePerceptionsModal";
import DocumentRecordGrid from "./components/DocumentRecordGrid";
import {
    asString,
    formatDate,
    formatMoney,
    normalizePaymentsPayload,
    pickField,
} from "./lib/recordFields";

function buildDocumentSearchLabel(
    doc: Pick<IFDocument, "documentNumber" | "unDocumentTypeCode" | "status">,
    typeNameByCode: Record<number, string>
): string {
    const typeName = typeNameByCode[doc.unDocumentTypeCode];
    const number = doc.documentNumber?.trim() || "Sin número";
    const status = getDocumentStatusLabel(doc.status);
    return [typeName, number, status].filter(Boolean).join(" · ");
}

const DocumentDetailClient = () => {
    const { token, currentCompany, loading: authLoading, permissions, isSuperAdmin } =
        useAuth();
    const searchParams = useSearchParams();
    const id = searchParams.get("id");
    const searchScope = `${currentCompany?.id ?? ""}:${Boolean(token)}`;

    const [detail, setDetail] = useState<IFDocumentFull | null>(null);
    const [documents, setDocuments] = useState<IFDocument[]>([]);
    const [editOpen, setEditOpen] = useState(false);
    const [paymentModalOpen, setPaymentModalOpen] = useState(false);
    const [recalcPerceptionsOpen, setRecalcPerceptionsOpen] = useState(false);
    const [paymentsPayload, setPaymentsPayload] = useState<{
        schedule: Record<string, unknown>[];
        payments: Record<string, unknown>[];
        allocations: Record<string, unknown>[];
    }>({ schedule: [], payments: [], allocations: [] });
    const [documentTypes, setDocumentTypes] = useState<IFCodelistDocumentType[]>([]);
    const [loading, setLoading] = useState(false);
    const [loadError, setLoadError] = useState(false);
    const [paymentsError, setPaymentsError] = useState(false);

    useEffect(() => {
        if (!token || !currentCompany?.id) return;
        let cancelled = false;

        Promise.all([
            codelistsService.getDocumentTypes(token, currentCompany.id),
            documentsService.getAll(
                { company_id: currentCompany.id, limit: 500, offset: 0 },
                token,
                currentCompany.id
            ),
        ])
            .then(([types, docsRes]) => {
                if (cancelled) return;
                setDocumentTypes(Array.isArray(types) ? types : []);
                setDocuments(docsRes.items || []);
            })
            .catch(() => {
                if (cancelled) return;
                setDocumentTypes([]);
                setDocuments([]);
            });

        return () => {
            cancelled = true;
        };
    }, [token, currentCompany?.id]);

    const loadDetail = useCallback(
        async (documentId: string, showSpinner = true) => {
            if (!token) return;
            try {
                if (showSpinner) setLoading(true);
                setLoadError(false);
                setPaymentsError(false);

                const [full, paymentsRes] = await Promise.all([
                    documentsService.getFullById(documentId, token, currentCompany?.id),
                    documentsService
                        .getPayments(documentId, token, currentCompany?.id)
                        .then((res) => {
                            setPaymentsError(false);
                            return normalizePaymentsPayload(res);
                        })
                        .catch((error) => {
                            const message =
                                error instanceof Error && error.message
                                    ? error.message
                                    : "No se pudieron cargar los pagos del comprobante";
                            notify(message, "error", 4000);
                            setPaymentsError(true);
                            return {
                                schedule: [] as Record<string, unknown>[],
                                payments: [] as Record<string, unknown>[],
                                allocations: [] as Record<string, unknown>[],
                            };
                        }),
                ]);

                setDetail(full);
                setPaymentsPayload(paymentsRes);
            } catch (error) {
                const message =
                    error instanceof Error && error.message
                        ? error.message
                        : "No se pudo cargar el comprobante";
                notify(message, "error", 4000);
                setDetail(null);
                setPaymentsPayload({ schedule: [], payments: [], allocations: [] });
                setLoadError(true);
            } finally {
                if (showSpinner) setLoading(false);
            }
        },
        [token, currentCompany?.id]
    );

    useEffect(() => {
        if (!id || !token) {
            setDetail(null);
            setPaymentsPayload({ schedule: [], payments: [], allocations: [] });
            setLoading(false);
            setLoadError(false);
            setPaymentsError(false);
            return;
        }
        void loadDetail(id, true);
    }, [id, token, loadDetail]);

    const canRegisterPayment = useMemo(() => {
        if (isSuperAdmin) return true;
        return permissions
            ? canDo("modify", ["issuanceConfig"], permissions)
            : false;
    }, [permissions, isSuperAdmin]);

    const typeNameByCode = useMemo(() => {
        const map: Record<number, string> = {};
        for (const type of documentTypes) {
            map[type.code] = type.name;
        }
        return map;
    }, [documentTypes]);

    const documentOptions = useMemo<DocumentSearchOption[]>(
        () =>
            documents.map((doc) => ({
                id: doc.id,
                label: buildDocumentSearchLabel(doc, typeNameByCode),
            })),
        [documents, typeNameByCode]
    );

    const header = detail?.header ?? null;
    const documentStatus = asString(
        pickField(header, "status"),
        ""
    ).toLowerCase();
    const canRecalculatePerceptions =
        canRegisterPayment &&
        (documentStatus === "draft" || documentStatus === "validated");
    const currency = asString(
        pickField(header, "currency_code", "currencyCode"),
        "ARS"
    );
    const typeCode = pickField(header, "un_document_type_code", "unDocumentTypeCode");
    const typeName =
        typeof typeCode === "number"
            ? typeNameByCode[typeCode]
            : null;

    const documentNumber = asString(
        pickField(header, "document_number", "documentNumber"),
        ""
    );
    const selectedLabel = useMemo(() => {
        if (documentNumber) {
            return [
                typeName,
                documentNumber,
                getDocumentStatusLabel(documentStatus),
            ]
                .filter(Boolean)
                .join(" · ");
        }
        return documentOptions.find((d) => d.id === id)?.label || null;
    }, [documentNumber, typeName, documentStatus, documentOptions, id]);

    const headerTitle = documentNumber
        ? `Comprobante: ${documentNumber}`
        : loading
          ? "Comprobante: Cargando..."
          : "Detalle de comprobante";

    const showInitialLoader = Boolean(
        id && !detail && (authLoading || loading || !token)
    );

    const lineColumns: IGenericDataGridColumn[] = useMemo(
        () => [
            {
                dataField: "line_number",
                caption: "Línea",
                width: 80,
                calculateDisplayValue: (row: Record<string, unknown>) =>
                    asString(pickField(row, "line_number", "lineNumber")),
            },
            {
                dataField: "description",
                caption: "Descripción",
                calculateDisplayValue: (row: Record<string, unknown>) =>
                    asString(pickField(row, "description", "item_name", "itemName")),
            },
            {
                dataField: "quantity",
                caption: "Cantidad",
                width: 100,
                dataType: "number",
                calculateDisplayValue: (row: Record<string, unknown>) =>
                    asString(pickField(row, "quantity", "qty")),
            },
            {
                dataField: "unit_code",
                caption: "UoM",
                width: 80,
                calculateDisplayValue: (row: Record<string, unknown>) =>
                    asString(pickField(row, "unit_code", "unitCode")),
            },
            {
                dataField: "unit_price",
                caption: "Precio",
                width: 120,
                calculateDisplayValue: (row: Record<string, unknown>) =>
                    formatMoney(pickField(row, "unit_price", "unitPrice"), currency),
            },
            {
                dataField: "line_extension_amount",
                caption: "Importe",
                width: 130,
                calculateDisplayValue: (row: Record<string, unknown>) =>
                    formatMoney(
                        pickField(row, "line_extension_amount", "lineExtensionAmount"),
                        currency
                    ),
            },
            {
                dataField: "item_id",
                caption: "Ítem",
                calculateDisplayValue: (row: Record<string, unknown>) =>
                    asString(pickField(row, "item_id", "itemId")),
            },
        ],
        [currency]
    );

    const taxColumns: IGenericDataGridColumn[] = useMemo(
        () => [
            {
                dataField: "line_number",
                caption: "Línea",
                width: 80,
                calculateDisplayValue: (row: Record<string, unknown>) =>
                    asString(pickField(row, "line_number", "lineNumber", "document_line_id")),
            },
            {
                dataField: "country_tax_scheme_id",
                caption: "Esquema",
                calculateDisplayValue: (row: Record<string, unknown>) =>
                    asString(
                        pickField(
                            row,
                            "country_tax_scheme_id",
                            "countryTaxSchemeId",
                            "tax_scheme_id"
                        )
                    ),
            },
            {
                dataField: "taxable_amount",
                caption: "Base",
                width: 120,
                calculateDisplayValue: (row: Record<string, unknown>) =>
                    formatMoney(
                        pickField(row, "taxable_amount", "taxableAmount"),
                        currency
                    ),
            },
            {
                dataField: "tax_amount",
                caption: "Impuesto",
                width: 120,
                calculateDisplayValue: (row: Record<string, unknown>) =>
                    formatMoney(pickField(row, "tax_amount", "taxAmount"), currency),
            },
        ],
        [currency]
    );

    const aggregateColumns: IGenericDataGridColumn[] = useMemo(
        () => [
            {
                dataField: "tax_category",
                caption: "Categoría",
                calculateDisplayValue: (row: Record<string, unknown>) =>
                    asString(
                        pickField(row, "tax_category", "taxCategory", "category", "name")
                    ),
            },
            {
                dataField: "taxable_amount",
                caption: "Base",
                width: 120,
                calculateDisplayValue: (row: Record<string, unknown>) =>
                    formatMoney(
                        pickField(row, "taxable_amount", "taxableAmount"),
                        currency
                    ),
            },
            {
                dataField: "tax_amount",
                caption: "Impuesto",
                width: 120,
                calculateDisplayValue: (row: Record<string, unknown>) =>
                    formatMoney(pickField(row, "tax_amount", "taxAmount"), currency),
            },
        ],
        [currency]
    );

    const linkColumns: IGenericDataGridColumn[] = useMemo(
        () => [
            {
                dataField: "line_number",
                caption: "Línea",
                width: 80,
                calculateDisplayValue: (row: Record<string, unknown>) =>
                    asString(pickField(row, "line_number", "lineNumber")),
            },
            {
                dataField: "quantity",
                caption: "Cantidad",
                width: 100,
                calculateDisplayValue: (row: Record<string, unknown>) =>
                    asString(pickField(row, "quantity")),
            },
            {
                dataField: "sale_order_line_id",
                caption: "Línea pedido",
                calculateDisplayValue: (row: Record<string, unknown>) =>
                    asString(pickField(row, "sale_order_line_id", "saleOrderLineId")),
            },
            {
                dataField: "source_document_line_id",
                caption: "Línea origen",
                calculateDisplayValue: (row: Record<string, unknown>) =>
                    asString(
                        pickField(row, "source_document_line_id", "sourceDocumentLineId")
                    ),
            },
            {
                dataField: "stock_move_id",
                caption: "Move",
                calculateDisplayValue: (row: Record<string, unknown>) =>
                    asString(pickField(row, "stock_move_id", "stockMoveId")),
            },
            {
                dataField: "purchase_order_line_id",
                caption: "Línea OC",
                calculateDisplayValue: (row: Record<string, unknown>) =>
                    asString(
                        pickField(row, "purchase_order_line_id", "purchaseOrderLineId")
                    ),
            },
        ],
        []
    );

    const paymentColumns: IGenericDataGridColumn[] = useMemo(
        () => [
            {
                dataField: "id",
                caption: "ID",
                calculateDisplayValue: (row: Record<string, unknown>) =>
                    asString(pickField(row, "id", "payment_id", "paymentId")),
            },
            {
                dataField: "amount",
                caption: "Importe",
                width: 120,
                calculateDisplayValue: (row: Record<string, unknown>) =>
                    formatMoney(pickField(row, "amount"), currency),
            },
            {
                dataField: "method",
                caption: "Medio",
                calculateDisplayValue: (row: Record<string, unknown>) =>
                    asString(
                        pickField(
                            row,
                            "method",
                            "payment_method_id",
                            "paymentMethodId",
                            "payment_method_name"
                        )
                    ),
            },
            {
                dataField: "reference",
                caption: "Referencia",
                calculateDisplayValue: (row: Record<string, unknown>) =>
                    asString(pickField(row, "reference")),
            },
            {
                dataField: "created_at",
                caption: "Fecha",
                width: 120,
                calculateDisplayValue: (row: Record<string, unknown>) =>
                    formatDate(pickField(row, "created_at", "createdAt", "date", "paid_at")),
            },
            {
                dataField: "withholdings",
                caption: "Retenciones",
                calculateDisplayValue: (row: Record<string, unknown>) => {
                    const raw = pickField(row, "withholdings", "withholding_taxes");
                    if (Array.isArray(raw) && raw.length) return String(raw.length);
                    const n = pickField(row, "withholdings_count", "withholdingsCount");
                    return n != null ? String(n) : "—";
                },
                width: 100,
            },
        ],
        [currency]
    );

    const scheduleColumns: IGenericDataGridColumn[] = useMemo(
        () => [
            {
                dataField: "sequence",
                caption: "Cuota",
                width: 80,
                calculateDisplayValue: (row: Record<string, unknown>) =>
                    asString(pickField(row, "sequence", "seq")),
            },
            {
                dataField: "due_date",
                caption: "Vencimiento",
                width: 120,
                calculateDisplayValue: (row: Record<string, unknown>) =>
                    formatDate(pickField(row, "due_date", "dueDate")),
            },
            {
                dataField: "amount",
                caption: "Importe",
                width: 120,
                calculateDisplayValue: (row: Record<string, unknown>) =>
                    formatMoney(pickField(row, "amount"), currency),
            },
            {
                dataField: "payment_term_id",
                caption: "Término",
                calculateDisplayValue: (row: Record<string, unknown>) =>
                    asString(pickField(row, "payment_term_id", "paymentTermId")),
            },
        ],
        [currency]
    );

    const allocationColumns: IGenericDataGridColumn[] = useMemo(
        () => [
            {
                dataField: "id",
                caption: "ID",
                calculateDisplayValue: (row: Record<string, unknown>) =>
                    asString(pickField(row, "id")),
            },
            {
                dataField: "amount",
                caption: "Importe",
                width: 120,
                calculateDisplayValue: (row: Record<string, unknown>) =>
                    formatMoney(pickField(row, "amount"), currency),
            },
            {
                dataField: "schedule_id",
                caption: "Cuota",
                calculateDisplayValue: (row: Record<string, unknown>) =>
                    asString(pickField(row, "schedule_id", "scheduleId")),
            },
            {
                dataField: "document_line_id",
                caption: "Línea",
                calculateDisplayValue: (row: Record<string, unknown>) =>
                    asString(pickField(row, "document_line_id", "documentLineId")),
            },
        ],
        [currency]
    );

    const paymentSchedule =
        paymentsPayload.schedule.length > 0
            ? paymentsPayload.schedule
            : detail?.payment?.schedule ?? [];
    const paymentRows =
        paymentsPayload.payments.length > 0
            ? paymentsPayload.payments
            : detail?.payment?.payments ?? [];
    const allocationRows =
        paymentsPayload.allocations.length > 0
            ? paymentsPayload.allocations
            : detail?.payment?.allocations ?? [];

    const detailTabs: ITabItem[] = useMemo(() => {
        if (!detail || !id) return [];
        return [
            {
                id: "lines",
                label: "Líneas",
                content: (
                    <DocumentRecordGrid
                        gridId={`document-${id}-lines`}
                        rows={detail.lines ?? []}
                        columns={lineColumns}
                        noDataText="El comprobante no tiene líneas"
                        loading={loading}
                        onRefresh={() => void loadDetail(id, false)}
                        refreshDisabled={loading}
                    />
                ),
            },
            {
                id: "taxes",
                label: "Impuestos",
                content: (
                    <div className="w-full h-full min-h-0 flex flex-col gap-2 p-2">
                        <div className="flex items-center justify-between gap-2 px-1 shrink-0">
                            <p className="text-xs text-main/50 m-0">Impuestos por línea</p>
                            {canRecalculatePerceptions && (
                                <Button
                                    text="Recalcular percepciones"
                                    icon="refresh"
                                    stylingMode="outlined"
                                    height={28}
                                    disabled={loading}
                                    onClick={() => setRecalcPerceptionsOpen(true)}
                                />
                            )}
                        </div>
                        <div className="flex-1 min-h-0">
                            <DocumentRecordGrid
                                gridId={`document-${id}-line-taxes`}
                                rows={detail.lineTaxes ?? []}
                                columns={taxColumns}
                                noDataText="Sin impuestos por línea"
                                loading={loading}
                                onRefresh={() => void loadDetail(id, false)}
                                refreshDisabled={loading}
                            />
                        </div>
                        <div className="h-1/3 min-h-[160px]">
                            <p className="text-xs text-main/50 px-1 pb-1">
                                Agregados (incl. percepciones)
                            </p>
                            <DocumentRecordGrid
                                gridId={`document-${id}-tax-aggregates`}
                                rows={detail.taxAggregates ?? []}
                                columns={aggregateColumns}
                                noDataText="Sin agregados de impuestos"
                            />
                        </div>
                    </div>
                ),
            },
            {
                id: "links",
                label: "Vínculos",
                content: (
                    <DocumentRecordGrid
                        gridId={`document-${id}-links`}
                        rows={detail.sourceLinks ?? []}
                        columns={linkColumns}
                        noDataText="El comprobante no tiene vínculos de origen"
                        loading={loading}
                        onRefresh={() => void loadDetail(id, false)}
                        refreshDisabled={loading}
                    />
                ),
            },
            {
                id: "payments",
                label: "Pagos",
                content: (
                    <div className="w-full h-full min-h-0 flex flex-col gap-2 p-2 overflow-hidden">
                        <div className="flex-1 min-h-0 flex flex-col">
                            <div className="flex items-center justify-between gap-2 px-1 pb-1 shrink-0">
                                <p className="text-xs text-main/50 m-0">Pagos</p>
                                {canRegisterPayment && id && (
                                    <Button
                                        text="Registrar pago"
                                        icon="plus"
                                        stylingMode="outlined"
                                        height={28}
                                        disabled={loading}
                                        onClick={() => setPaymentModalOpen(true)}
                                    />
                                )}
                            </div>
                            <div className="flex-1 min-h-0">
                                <DocumentRecordGrid
                                    gridId={`document-${id}-payments`}
                                    rows={paymentRows}
                                    columns={paymentColumns}
                                    noDataText={
                                        paymentsError
                                            ? "No se pudieron cargar los pagos. Usá Actualizar para reintentar."
                                            : "El comprobante no tiene pagos registrados"
                                    }
                                    loading={loading}
                                    onRefresh={() => void loadDetail(id, false)}
                                    refreshDisabled={loading}
                                />
                            </div>
                        </div>
                        {(paymentSchedule.length > 0 || allocationRows.length > 0) && (
                            <div className="h-[40%] min-h-[180px] grid grid-cols-1 lg:grid-cols-2 gap-2">
                                <div className="min-h-0 flex flex-col">
                                    <p className="text-xs text-main/50 px-1 pb-1 shrink-0">
                                        Plan de cuotas
                                    </p>
                                    <div className="flex-1 min-h-0">
                                        <DocumentRecordGrid
                                            gridId={`document-${id}-schedule`}
                                            rows={paymentSchedule}
                                            columns={scheduleColumns}
                                            noDataText="Sin plan de cuotas"
                                        />
                                    </div>
                                </div>
                                <div className="min-h-0 flex flex-col">
                                    <p className="text-xs text-main/50 px-1 pb-1 shrink-0">
                                        Imputaciones
                                    </p>
                                    <div className="flex-1 min-h-0">
                                        <DocumentRecordGrid
                                            gridId={`document-${id}-allocations`}
                                            rows={allocationRows}
                                            columns={allocationColumns}
                                            noDataText="Sin imputaciones"
                                        />
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                ),
            },
        ];
    }, [
        detail,
        id,
        lineColumns,
        taxColumns,
        aggregateColumns,
        linkColumns,
        paymentColumns,
        scheduleColumns,
        allocationColumns,
        paymentRows,
        paymentSchedule,
        allocationRows,
        paymentsError,
        loading,
        loadDetail,
        canRegisterPayment,
        canRecalculatePerceptions,
    ]);

    const failedTabs: ITabItem[] = useMemo(() => {
        if (!id || !loadError) return [];
        return [
            {
                id: "lines",
                label: "Líneas",
                content: (
                    <DocumentRecordGrid
                        gridId="document-detail-error-lines"
                        rows={[]}
                        columns={lineColumns}
                        noDataText="No se pudieron cargar las líneas. Usá Actualizar para reintentar."
                        loading={loading}
                        onRefresh={() => void loadDetail(id, true)}
                        refreshDisabled={loading}
                    />
                ),
            },
            {
                id: "payments",
                label: "Pagos",
                content: (
                    <DocumentRecordGrid
                        gridId="document-detail-error-payments"
                        rows={[]}
                        columns={paymentColumns}
                        noDataText="No se pudieron cargar los pagos. Usá Actualizar para reintentar."
                        loading={loading}
                        onRefresh={() => void loadDetail(id, true)}
                        refreshDisabled={loading}
                    />
                ),
            },
        ];
    }, [id, loadError, lineColumns, paymentColumns, loading, loadDetail]);

    return (
        <div className="flex flex-col w-full h-full min-h-0 gap-y-1.5 overflow-hidden rounded-dx font-sans">
            <SectionHeader title={headerTitle}>
                <p className="text-xs text-main/50">
                    Buscá un comprobante para consultar cabecera, líneas, impuestos, vínculos y pagos.
                </p>
            </SectionHeader>

            <div className="flex-1 flex flex-col min-h-0 gap-1.5 overflow-hidden">
                <div className="w-full flex items-center gap-2 shrink-0">
                    <div className="flex-1 min-w-0">
                        <DocumentDetailSearch
                            key={`${searchScope}:${id ? "selected" : "empty"}`}
                            value={id || null}
                            documents={documentOptions}
                            selectedLabel={selectedLabel}
                            disabled={authLoading || !token}
                        />
                    </div>
                    {id && (
                        <div className="flex shrink-0 items-center gap-2">
                            {detail && (
                                <DocumentLifecycleActions
                                    key={id}
                                    documentId={id}
                                    detail={detail}
                                    onChanged={() => void loadDetail(id, false)}
                                    onEditDraft={() => setEditOpen(true)}
                                />
                            )}
                            <Button
                                icon="refresh"
                                hint="Actualizar"
                                stylingMode="text"
                                disabled={loading}
                                onClick={() => void loadDetail(id, true)}
                            />
                        </div>
                    )}
                </div>

                <div className="flex-1 min-h-0 overflow-hidden flex flex-col gap-y-2">
                    {showInitialLoader ? (
                        <div className="h-full flex items-center justify-center rounded-dx border border-main/10 bg-primary-950/30 min-h-[300px]">
                            <p className="text-main/50 text-sm animate-pulse">
                                Cargando comprobante...
                            </p>
                        </div>
                    ) : !id ? (
                        <GenericEmpty
                            title="Ningún comprobante seleccionado"
                            description="Utilizá el buscador de arriba para abrir la ficha."
                        />
                    ) : loadError && !detail ? (
                        <div className="w-full flex-1 min-h-0 overflow-hidden flex flex-col">
                            <GenericTabs
                                variant="folder"
                                defaultTabId="lines"
                                keepMounted
                                tabs={failedTabs}
                                containerClassName="flex flex-col w-full h-full min-h-0"
                                headerClassName="flex items-stretch gap-0 w-full shrink-0 relative z-[1] bg-primary-500/20 border border-main/20 border-b-0 rounded-t-dx"
                                contentClassName="flex-1 min-h-0 overflow-hidden flex flex-col relative bg-primary-500 border border-main/20 rounded-b-dx"
                            />
                        </div>
                    ) : detail ? (
                        <>
                            <DocumentDetailHeader header={detail.header} typeName={typeName} />
                            <div className="w-full flex-1 min-h-0 overflow-hidden flex flex-col">
                                <GenericTabs
                                    variant="folder"
                                    defaultTabId="lines"
                                    keepMounted
                                    tabs={detailTabs}
                                    containerClassName="flex flex-col w-full h-full min-h-0"
                                    headerClassName="flex items-stretch gap-0 w-full shrink-0 relative z-[1] bg-primary-500/20 border border-main/20 border-b-0 rounded-t-dx"
                                    contentClassName="flex-1 min-h-0 overflow-hidden flex flex-col relative bg-primary-500 border border-main/20 rounded-b-dx"
                                />
                            </div>
                        </>
                    ) : null}
                </div>
            </div>

            {editOpen && id && (
                <DocumentInvoiceFormModal
                    isOpen={editOpen}
                    mode="edit"
                    documentId={id}
                    onClose={() => setEditOpen(false)}
                    onSuccess={() => {
                        setEditOpen(false);
                        void loadDetail(id, false);
                    }}
                />
            )}

            {id && (
                <DocumentPaymentModal
                    isOpen={paymentModalOpen}
                    documentId={id}
                    schedule={paymentsPayload.schedule}
                    onClose={() => setPaymentModalOpen(false)}
                    onSuccess={() => void loadDetail(id, false)}
                />
            )}

            {id && (
                <DocumentRecalculatePerceptionsModal
                    isOpen={recalcPerceptionsOpen}
                    documentId={id}
                    onClose={() => setRecalcPerceptionsOpen(false)}
                    onSuccess={() => void loadDetail(id, false)}
                />
            )}
        </div>
    );
};

export default DocumentDetailClient;
