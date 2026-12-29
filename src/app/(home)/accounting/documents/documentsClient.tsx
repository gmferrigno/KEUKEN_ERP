'use client';

import { canDo } from "@repo/access";
import { documentsService } from "@repo/erp-services/documents.service";
import { codelistsService } from "@repo/erp-services/codelists.service";
import { IBDocumentsListParams, IFCodelistDocumentType } from "@repo/api-contracts/erp";
import { Button, escapeHtmlValue, GenericDataGrid, IGenericDataGridColumn } from '@repo/devextreme';
import { useAuth } from "@/contexts/AuthContext";
import { createGridStateStorage } from "@/lib/storage/gridStateStorage";
import CustomStore from "devextreme/data/custom_store";
import { CheckBox } from 'devextreme-react/check-box';
import notify from "devextreme/ui/notify";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import DocumentsFilters, {
    type TDocumentsListFilters,
} from "./components/DocumentsFilters";
import DocumentInvoiceFormModal from "./components/DocumentInvoiceFormModal";
import { getDocumentStatusLabel } from "@/app/lib/constants/document.constants";

const { customLoad, customSave } = createGridStateStorage({ gridId: 'documents-grid' });

const DocumentsClient = () => {
    const { token, currentCompany, permissions, isSuperAdmin } = useAuth();
    const gridRef = useRef<any>(null);
    const [refreshVersion, setRefreshVersion] = useState(0);
    const [filters, setFilters] = useState<TDocumentsListFilters>({});
    const [documentTypes, setDocumentTypes] = useState<IFCodelistDocumentType[]>([]);
    const [formOpen, setFormOpen] = useState(false);
    const [formMode, setFormMode] = useState<"create" | "edit">("create");
    const [editDocumentId, setEditDocumentId] = useState<string | null>(null);

    const canWrite =
        isSuperAdmin ||
        (permissions ? canDo("modify", ["issuanceConfig"], permissions) : false);

    useEffect(() => {
        if (!token || !currentCompany?.id) return;
        let cancelled = false;
        codelistsService
            .getDocumentTypes(token, currentCompany.id)
            .then((types) => {
                if (!cancelled) setDocumentTypes(Array.isArray(types) ? types : []);
            })
            .catch(() => {
                if (!cancelled) setDocumentTypes([]);
            });
        return () => {
            cancelled = true;
        };
    }, [token, currentCompany?.id]);

    const typeNameByCode = useMemo(() => {
        const map: Record<number, string> = {};
        for (const type of documentTypes) {
            map[type.code] = type.name;
        }
        return map;
    }, [documentTypes]);

    const handleFiltersChange = useCallback((patch: Partial<TDocumentsListFilters>) => {
        setFilters((prev) => ({ ...prev, ...patch }));
        setRefreshVersion((v) => v + 1);
    }, []);

    const dataSource = useMemo(() => {
        return new CustomStore({
            key: 'id',
            load: async (loadOptions) => {
                const searchParams: IBDocumentsListParams = {
                    limit: loadOptions.take || 20,
                    offset: loadOptions.skip || 0,
                };

                if (currentCompany?.id) searchParams.company_id = currentCompany.id;
                if (filters.status) searchParams.status = filters.status;
                if (filters.unDocumentTypeCode != null) {
                    searchParams.un_document_type_code = filters.unDocumentTypeCode;
                }
                if (filters.customerId) searchParams.customer_id = filters.customerId;
                if (filters.supplierId) searchParams.supplier_id = filters.supplierId;
                if (filters.documentNumber) searchParams.document_number = filters.documentNumber;
                if (filters.dispatchCode) searchParams.dispatch_code = filters.dispatchCode;
                if (filters.dateFrom) searchParams.date_from = filters.dateFrom;
                if (filters.dateTo) searchParams.date_to = filters.dateTo;

                try {
                    const response = await documentsService.getAll(
                        searchParams,
                        token!,
                        currentCompany?.id
                    );
                    return {
                        data: response.items,
                        totalCount: response.metadata.totalItems,
                    };
                } catch (error: unknown) {
                    const errorMessage =
                        error instanceof Error && error.message
                            ? error.message
                            : 'Error al cargar los documentos';
                    notify(errorMessage, 'error', 3000);
                    return {
                        data: [],
                        totalCount: 0,
                    };
                }
            },
        });
    }, [refreshVersion, token, currentCompany?.id, filters]);

    const columns: IGenericDataGridColumn[] = useMemo(() => [
        {
            dataField: 'id',
            caption: 'ID',
            allowEditing: false,
            visible: false,
        },
        {
            dataField: 'companyId',
            caption: 'Compañía',
            visible: false,
        },
        {
            dataField: 'unDocumentTypeCode',
            caption: 'Tipo',
            width: 180,
            calculateDisplayValue: (row: { unDocumentTypeCode?: number }) => {
                if (row?.unDocumentTypeCode == null) return '—';
                const name = typeNameByCode[row.unDocumentTypeCode];
                return name
                    ? `${row.unDocumentTypeCode} · ${name}`
                    : String(row.unDocumentTypeCode);
            },
        },
        {
            dataField: 'documentNumber',
            caption: 'Número Documento',
            allowSorting: true,
            alignment: 'left',
        },
        {
            dataField: 'dispatchCode',
            caption: 'Código Despacho',
            allowSorting: true,
            alignment: 'left',
        },
        {
            dataField: 'issueDate',
            caption: 'Fecha Emisión',
            dataType: 'date',
            format: 'yyyy-MM-dd',
            width: 130,
            alignment: 'center',
        },
        {
            dataField: 'currencyCode',
            caption: 'Moneda',
            width: 90,
            alignment: 'center',
        },
        {
            dataField: 'customerId',
            caption: 'ID Cliente',
            visible: false,
        },
        {
            dataField: 'supplierId',
            caption: 'ID Proveedor',
            visible: false,
        },
        {
            dataField: 'status',
            caption: 'Estado',
            width: 130,
            alignment: 'center',
            cellTemplate: (container: HTMLElement, options: { value?: string }) => {
                const status = options.value || '';
                const label = getDocumentStatusLabel(status);
                const statusUpper = status.toUpperCase();
                let bgClass = 'bg-gray-500/20 text-gray-500 dark:text-gray-400 border-gray-500/20';

                if (statusUpper === 'VALIDATED' || statusUpper === 'AUTHORIZED' || statusUpper === 'SENT') {
                    bgClass = 'bg-focus-500/20 text-focus-100 border-focus-500/30';
                } else if (statusUpper === 'CANCELLED' || statusUpper === 'REJECTED') {
                    bgClass = 'bg-red-500/20 text-red-400 border-red-500/30';
                } else if (statusUpper === 'DRAFT') {
                    bgClass = 'bg-amber-500/20 text-amber-600 border-amber-500/30';
                }

                container.innerHTML = `<span class="px-1.5 py-0.5 text-[10px] font-semibold rounded-[3px] border uppercase tracking-wider ${bgClass}">${escapeHtmlValue(label)}</span>`;
            },
        },
        {
            dataField: 'totalPayable',
            caption: 'Total a Pagar',
            dataType: 'number',
            format: { type: 'fixedPoint', precision: 2 },
            alignment: 'right',
            width: 140,
            cellTemplate: (container: HTMLElement, options: any) => {
                const value = options.value || 0;
                const formatted = new Intl.NumberFormat('es-AR', {
                    style: 'currency',
                    currency: options.data.currencyCode || 'ARS',
                }).format(value);
                container.innerHTML = `<span class="font-mono font-semibold text-emerald-600 dark:text-emerald-400">${escapeHtmlValue(formatted)}</span>`;
            },
        },
        {
            dataField: 'isPaid',
            caption: 'Pagado',
            width: 100,
            alignment: 'center',
            cellRender: (cellData: any) => (
                <div className="flex justify-center items-center h-full">
                    <CheckBox value={cellData.value} readOnly />
                </div>
            ),
        },
        {
            dataField: 'hasDiscounts',
            caption: 'Tiene Desc.',
            width: 100,
            alignment: 'center',
            cellRender: (cellData: any) => (
                <div className="flex justify-center items-center h-full">
                    <CheckBox value={cellData.value} readOnly />
                </div>
            ),
        },
        {
            dataField: 'discountTotal',
            caption: 'Descuento Total',
            dataType: 'number',
            format: { type: 'fixedPoint', precision: 2 },
            alignment: 'right',
            width: 130,
            cellTemplate: (container: HTMLElement, options: any) => {
                const value = options.value || 0;
                const formatted = new Intl.NumberFormat('es-AR', {
                    style: 'currency',
                    currency: options.data.currencyCode || 'ARS',
                }).format(value);
                container.innerHTML = `<span class="font-mono text-gray-500">${escapeHtmlValue(formatted)}</span>`;
            },
        },
    ], [typeNameByCode]);

    const actions = useMemo(
        () =>
            canWrite
                ? [
                      {
                          icon: "edit",
                          hint: "Editar borrador",
                          visible: (row: { status?: string }) => {
                              const status = (row.status || "").toLowerCase();
                              return status === "draft" || status === "rejected";
                          },
                          onClick: (row: { id: string }) => {
                              setFormMode("edit");
                              setEditDocumentId(row.id);
                              setFormOpen(true);
                          },
                      },
                  ]
                : undefined,
        [canWrite]
    );

    return (
        <div className="flex flex-col w-full min-w-full h-full bg-dx-primary/10 rounded-dx font-sans overflow-hidden">
            <div className="w-full h-full flex flex-col gap-2 p-2 min-h-0">
                <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                        <DocumentsFilters filters={filters} onChange={handleFiltersChange} />
                    </div>
                    {canWrite && (
                        <Button
                            text="Nueva factura"
                            type="default"
                            stylingMode="contained"
                            className="!bg-focus-300 !text-variant shrink-0"
                            onClick={() => {
                                setFormMode("create");
                                setEditDocumentId(null);
                                setFormOpen(true);
                            }}
                        />
                    )}
                </div>
                <div className="flex-1 min-h-0">
                    <GenericDataGrid
                        ref={gridRef}
                        gridId="documents-grid"
                        keyExpr="id"
                        dataSource={dataSource}
                        remoteOperations={true}
                        columns={columns}
                        columnDefaults={{ allowFiltering: false, allowHeaderFiltering: false }}
                        allowColumnReordering={true}
                        allowColumnResizing={true}
                        showBorders={true}
                        rowAlternationEnabled={true}
                        hoverStateEnabled={true}
                        paging={{ enabled: true, pageSize: 20, pageSizes: [10, 20, 50, 100] }}
                        sorting={{ mode: 'multiple' }}
                        filterRow={false}
                        headerFilter={false}
                        filterPanel={false}
                        grouping={{ autoExpandAll: false, contextMenuEnabled: true }}
                        groupPanel={true}
                        searchPanel={{
                            visible: true,
                            width: 350,
                            placeholder: 'Buscar documentos...',
                            highlightSearchText: true,
                        }}
                        selection={{ mode: 'none' }}
                        actions={actions}
                        editing={{
                            allowAdding: false,
                            allowUpdating: false,
                            allowDeleting: false,
                            allowDetail: true,
                            useIcons: true,
                            onViewDetails: (data: { id: string }) => {
                                window.open(`/accounting/documentDetail?id=${data.id}`, '_blank');
                            },
                        }}
                        export={{
                            enabled: true,
                            fileName: 'Documentos',
                            allowExportSelectedData: true,
                            formats: ['xlsx'],
                        }}
                        columnChooser={true}
                        columnFixing={true}
                        stateStoring={{
                            enabled: true,
                            type: 'custom',
                            storageKey: 'documents-grid',
                            savingTimeout: 1000,
                            customLoad,
                            customSave,
                        }}
                        scrolling={{ mode: 'standard' }}
                        onToolbarPreparing={(e) => {
                            e.toolbarOptions.items.unshift({
                                location: 'after',
                                widget: 'dxButton',
                                options: {
                                    icon: 'refresh',
                                    hint: 'Actualizar',
                                    onClick: () => setRefreshVersion((v) => v + 1),
                                },
                            });
                        }}
                    />
                </div>
            </div>

            {formOpen && (
                <DocumentInvoiceFormModal
                    isOpen={formOpen}
                    mode={formMode}
                    documentId={editDocumentId}
                    onClose={() => {
                        setFormOpen(false);
                        setEditDocumentId(null);
                    }}
                    onSuccess={(id) => {
                        setFormOpen(false);
                        setEditDocumentId(null);
                        setRefreshVersion((v) => v + 1);
                        if (id) {
                            window.open(`/accounting/documentDetail?id=${id}`, "_blank");
                        }
                    }}
                />
            )}
        </div>
    );
};

export default DocumentsClient;
