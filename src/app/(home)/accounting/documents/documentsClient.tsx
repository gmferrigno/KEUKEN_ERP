'use client';

import { canDo } from "@repo/access";
import { documentsService } from "@repo/erp-services/documents.service";
import { codelistsService } from "@repo/erp-services/codelists.service";
import {
    IBDocumentsListParams,
    IFCodelistDocumentType,
    parseDevExtremeFilterToBackend,
} from "@repo/api-contracts/erp";
import { escapeHtmlValue, GenericDataGrid, IGenericDataGridColumn } from '@repo/devextreme';
import { useAuth } from "@/contexts/AuthContext";
import { createGridStateStorage } from "@/lib/storage/gridStateStorage";
import CustomStore from "devextreme/data/custom_store";
import { CheckBox } from 'devextreme-react/check-box';
import notify from "devextreme/ui/notify";
import { useEffect, useMemo, useRef, useState } from "react";
import DocumentInvoiceFormModal from "./components/DocumentInvoiceFormModal";
import {
    DOCUMENT_STATUSES,
    getDocumentStatusLabel,
} from "@/app/lib/constants/document.constants";

const { customLoad, customSave } = createGridStateStorage({ gridId: 'documents-grid' });

const DocumentsClient = () => {
    const { token, currentCompany, permissions, isSuperAdmin } = useAuth();
    const gridRef = useRef<any>(null);
    const [refreshVersion, setRefreshVersion] = useState(0);
    const [documentTypes, setDocumentTypes] = useState<IFCodelistDocumentType[]>([]);
    const [formOpen, setFormOpen] = useState(false);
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

    const dataSource = useMemo(() => {
        return new CustomStore({
            key: 'id',
            load: async (loadOptions) => {
                const fromDx = parseDevExtremeFilterToBackend(loadOptions.filter);
                const searchParams: IBDocumentsListParams = {
                    limit: loadOptions.take || 20,
                    offset: loadOptions.skip || 0,
                    ...fromDx,
                };

                if (currentCompany?.id) searchParams.company_id = currentCompany.id;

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
    }, [refreshVersion, token, currentCompany?.id]);

    const columns: IGenericDataGridColumn[] = useMemo(() => [
        {
            dataField: 'id',
            caption: 'ID',
            allowEditing: false,
            visible: false,
            allowFiltering: false,
        },
        {
            dataField: 'companyId',
            caption: 'Compañía',
            visible: false,
            allowFiltering: false,
        },
        {
            dataField: 'unDocumentTypeCode',
            caption: 'Tipo',
            width: 180,
            dataType: 'number',
            lookup: {
                dataSource: documentTypes,
                valueExpr: 'code',
                displayExpr: (t: IFCodelistDocumentType) =>
                    t ? `${t.code} · ${t.name}` : '',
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
            selectedFilterOperation: 'between',
        },
        {
            dataField: 'currencyCode',
            caption: 'Moneda',
            width: 90,
            alignment: 'center',
            allowFiltering: false,
        },
        {
            dataField: 'customerId',
            caption: 'Cliente',
            width: 160,
        },
        {
            dataField: 'supplierId',
            caption: 'Proveedor',
            width: 160,
        },
        {
            dataField: 'status',
            caption: 'Estado',
            width: 130,
            alignment: 'center',
            lookup: {
                dataSource: [...DOCUMENT_STATUSES],
                valueExpr: 'id',
                displayExpr: 'name',
            },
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
            allowFiltering: false,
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
            allowFiltering: false,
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
            allowFiltering: false,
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
            allowFiltering: false,
            cellTemplate: (container: HTMLElement, options: any) => {
                const value = options.value || 0;
                const formatted = new Intl.NumberFormat('es-AR', {
                    style: 'currency',
                    currency: options.data.currencyCode || 'ARS',
                }).format(value);
                container.innerHTML = `<span class="font-mono text-gray-500">${escapeHtmlValue(formatted)}</span>`;
            },
        },
    ], [documentTypes]);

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
                              setEditDocumentId(row.id);
                              setFormOpen(true);
                          },
                      },
                  ]
                : undefined,
        [canWrite]
    );

    return (
        <div className="flex flex-col w-full h-full min-h-0 gap-2 overflow-hidden font-sans">
            <div className="flex-1 min-h-0 overflow-hidden rounded-dx bg-dx-primary/10">
                <GenericDataGrid
                    ref={gridRef}
                    gridId="documents-grid"
                    keyExpr="id"
                    dataSource={dataSource}
                    remoteOperations={{
                        filtering: true,
                        paging: true,
                        sorting: true,
                        grouping: false,
                        summary: false,
                    }}
                    columns={columns}
                    columnDefaults={{ allowFiltering: true, allowHeaderFiltering: false }}
                    allowColumnReordering={true}
                    allowColumnResizing={true}
                    showBorders={true}
                    rowAlternationEnabled={true}
                    hoverStateEnabled={true}
                    paging={{ enabled: true, pageSize: 20, pageSizes: [10, 20, 50, 100] }}
                    sorting={{ mode: 'multiple' }}
                    filterRow={true}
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
                    dataGridProps={{
                        syncLookupFilterValues: false,
                    }}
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
                />
            </div>

            {formOpen && editDocumentId && (
                <DocumentInvoiceFormModal
                    isOpen={formOpen}
                    mode="edit"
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
