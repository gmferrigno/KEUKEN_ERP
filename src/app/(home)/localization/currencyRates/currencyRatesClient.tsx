'use client';

import { canDo } from "@repo/access";
import type { IFCurrency, IFCurrencyRate } from "@repo/api-contracts/erp";
import { currencyRatesService } from "@repo/erp-services/payments_services/currencyRates.service";
import { GenericDataGrid, IGenericDataGridColumn } from '@repo/devextreme';
import { ensureCatalog, useCatalogCurrencies } from "@repo/store";
import { useAuth } from "@/contexts/AuthContext";
import { createGridStateStorage } from "@/lib/storage/gridStateStorage";
import CustomStore from "devextreme/data/custom_store";
import notify from "devextreme/ui/notify";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CurrencyRateCreationModal from "../components/actions/currencyRateCreation";

const { customLoad, customSave } = createGridStateStorage({ gridId: 'currency-rates-grid' });

/** El BE limita `limit` a 500; se trae el historial completo hasta ese tope y se pagina en cliente. */
const MAX_RATES = 500;

const CurrencyRatesClient = () => {
    const { token, currentCompany, permissions, loading, isSuperAdmin } = useAuth();
    const gridRef = useRef<any>(null);
    const currencies = useCatalogCurrencies() as IFCurrency[] | undefined;
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [selectedRate, setSelectedRate] = useState<IFCurrencyRate | null>(null);
    const [refreshVersion, setRefreshVersion] = useState(0);

    const canView = useMemo(() => {
        if (isSuperAdmin) return true;
        return permissions ? canDo('view', ['currencyRates'], permissions) : false;
    }, [permissions, isSuperAdmin]);

    const canModify = useMemo(() => {
        if (isSuperAdmin) return true;
        return permissions ? canDo('modify', ['currencyRates'], permissions) : false;
    }, [permissions, isSuperAdmin]);

    useEffect(() => {
        void ensureCatalog("currencies").catch(console.error);
    }, []);

    const companyId = currentCompany?.id;

    const dataSource = useMemo(() => {
        return new CustomStore({
            key: 'id',
            load: async () => {
                if (!companyId) return { data: [], totalCount: 0 };
                try {
                    const response = await currencyRatesService.getAll(token, companyId, { limit: MAX_RATES });
                    return {
                        data: response.items,
                        totalCount: response.items.length
                    };
                } catch (error: any) {
                    console.error('Error loading currency rates:', error);
                    const errorMessage = error instanceof Error && error.message
                        ? error.message
                        : 'Error al cargar los tipos de cambio';
                    notify(errorMessage, 'error', 3000);
                    return {
                        data: [],
                        totalCount: 0
                    };
                }
            }
        });
    }, [token, companyId, refreshVersion]);

    const refreshGrid = useCallback(() => {
        setRefreshVersion(prev => prev + 1);
        if (gridRef.current?.instance?.refresh) {
            gridRef.current.instance.refresh();
        } else if (gridRef.current?.refresh) {
            gridRef.current.refresh();
        }
    }, []);

    const actions = useMemo(() => [
        {
            icon: "edit",
            hint: "Editar",
            onClick: (data: IFCurrencyRate) => {
                setSelectedRate(data);
                setIsModalOpen(true);
            },
            visible: () => canModify,
        },
    ], [canModify]);

    const currencyLookup = useMemo(() => (currencies ?? []).map((c) => ({
        id: c.id,
        label: c.symbol ? `${c.isoCode} - ${c.name} (${c.symbol})` : `${c.isoCode} - ${c.name}`,
    })), [currencies]);

    const columns: IGenericDataGridColumn[] = useMemo(() => [
        {
            dataField: 'id',
            caption: 'ID',
            allowEditing: false,
            visible: false,
        },
        {
            dataField: 'currencyId',
            caption: 'Moneda',
            allowSorting: true,
            lookup: {
                dataSource: currencyLookup,
                valueExpr: 'id',
                displayExpr: 'label',
            },
        },
        {
            dataField: 'rate',
            caption: 'Tipo de cambio',
            dataType: 'number',
            alignment: 'right',
            format: { type: 'fixedPoint', precision: 4 },
            width: 180,
        },
        {
            dataField: 'rateDate',
            caption: 'Fecha',
            dataType: 'date',
            format: 'dd/MM/yyyy',
            sortOrder: 'desc',
            width: 160,
        },
        {
            dataField: 'companyId',
            caption: 'Alcance',
            width: 120,
            calculateCellValue: (row: any) => (row.companyId ? 'Compañía' : 'Global'),
        },
    ], [currencyLookup]);

    if (loading) {
        return null;
    }

    if (permissions && !canView) {
        return (
            <div className="flex flex-col items-center justify-center h-full w-full gap-y-5">
                <i className="dx-icon-eyeclose !text-[200px] !text-focus-500/20" />
                <p className="text-2xl font-bold text-main/60">No tienes permiso para acceder a esta página</p>
            </div>
        );
    }

    return (
        <div className="flex flex-col w-full min-w-full h-full rounded-dx font-sans overflow-hidden">
            <div className="w-full h-full flex flex-col">
                <div className="w-full flex-1 min-h-0">
                    <GenericDataGrid
                        ref={gridRef}
                        gridId="currency-rates-grid"
                        keyExpr="id"
                        dataSource={dataSource}
                        remoteOperations={false}
                        columns={columns}
                        actions={actions}
                        columnDefaults={{ allowFiltering: true, allowHeaderFiltering: true }}
                        allowColumnReordering={true}
                        allowColumnResizing={true}
                        showBorders={true}
                        rowAlternationEnabled={true}
                        hoverStateEnabled={true}
                        paging={{ enabled: true, pageSize: 20, pageSizes: [10, 20, 50, 100] }}
                        sorting={{ mode: 'multiple' }}
                        filterRow={true}
                        headerFilter={true}
                        filterPanel={true}
                        grouping={{ autoExpandAll: false, contextMenuEnabled: true }}
                        groupPanel={true}
                        searchPanel={{
                            visible: true,
                            width: 350,
                            placeholder: 'Buscar tipos de cambio...',
                            highlightSearchText: true
                        }}
                        selection={{ mode: 'none' }}
                        editing={{
                            allowAdding: canModify,
                            allowUpdating: false,
                            allowDeleting: false,
                            useIcons: true,
                            onAdd: () => {
                                setSelectedRate(null);
                                setIsModalOpen(true);
                            },
                        }}
                        export={{
                            enabled: true,
                            fileName: 'TiposDeCambio',
                            allowExportSelectedData: true,
                            formats: ['xlsx']
                        }}
                        columnChooser={true}
                        columnFixing={true}
                        summary={{
                            totalItems: [
                                {
                                    column: 'currencyId',
                                    summaryType: 'count',
                                    displayFormat: 'Total: {0} tipos de cambio'
                                },
                            ],
                        }}
                        stateStoring={{
                            enabled: true,
                            type: 'custom',
                            storageKey: 'currency-rates-grid',
                            savingTimeout: 1000,
                            customLoad,
                            customSave,
                        }}
                        scrolling={{ mode: 'standard' }}
                    />
                </div>
            </div>
            <CurrencyRateCreationModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onHidden={() => setSelectedRate(null)}
                onSuccess={refreshGrid}
                currencies={currencies ?? []}
                initialData={selectedRate}
            />
        </div>
    );
};

export default CurrencyRatesClient;
