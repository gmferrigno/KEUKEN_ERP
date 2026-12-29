'use client';

import { saleOrdersService } from "@repo/erp-services/priceLists/saleOrders.service";
import { GenericDataGrid, IGenericDataGridColumn } from '@repo/devextreme';
import { useAuth } from "@/contexts/AuthContext";
import { createGridStateStorage } from "@/lib/storage/gridStateStorage";
import CustomStore from "devextreme/data/custom_store";
import notify from "devextreme/ui/notify";
import { useCallback, useMemo, useRef, useState } from "react";
import { IFSaleOrdersListFilters } from "@repo/api-contracts/erp";
import { SALE_ORDER_STATES } from "@/app/lib/constants/saleOrder.constants";
import SaleOrdersFilters from "./components/SaleOrdersFilters";

const { customLoad, customSave } = createGridStateStorage({ gridId: 'saleorders-grid' });

const SaleOrdersClient = () => {
    const { token, loading, currentCompany } = useAuth();
    const gridRef = useRef<any>(null);
    const [filters, setFilters] = useState<IFSaleOrdersListFilters>({});

    const handleFiltersChange = useCallback((patch: Partial<IFSaleOrdersListFilters>) => {
        gridRef.current?.instance?.()?.pageIndex(0);
        setFilters((prev) => ({ ...prev, ...patch }));
    }, []);

    const dataSource = useMemo(() => {
        return new CustomStore({
            key: 'id',
            load: async (loadOptions) => {
                if (!currentCompany?.id || !token) {
                    return { data: [], totalCount: 0 };
                }

                try {
                    const skip = loadOptions.skip || 0;
                    const take = loadOptions.take || 50;

                    const response = await saleOrdersService.getAll(
                        token,
                        take,
                        skip,
                        { ...filters, companyId: currentCompany.id }
                    );
                    return {
                        data: response.items,
                        totalCount: response.metadata.totalItems
                    };
                } catch (error: any) {
                    console.error('Error loading sale orders:', error);
                    const errorMessage = error instanceof Error && error.message 
                        ? error.message 
                        : 'Error al cargar los pedidos de venta';
                    notify(errorMessage, 'error', 3000);
                    return { data: [], totalCount: 0 };
                }
            }
        });
    }, [filters, token, currentCompany?.id]);

    const columns: IGenericDataGridColumn[] = useMemo(() => [
        { dataField: 'id', caption: 'ID', visible: false, allowEditing: false },
        { dataField: 'name', caption: 'Nombre', allowEditing: false },
        { dataField: 'dateOrder', caption: 'Fecha de Orden', dataType: 'datetime', allowEditing: false },
        { dataField: 'customerName', caption: 'Cliente', allowEditing: false },
        { dataField: 'customerCode', caption: 'Código Cliente', allowEditing: false },
        { dataField: 'pricelistName', caption: 'Lista de Precios', allowEditing: false },
        { dataField: 'salesChannelName', caption: 'Canal de Ventas', allowEditing: false },
        { dataField: 'platformName', caption: 'Plataforma', allowEditing: false },
        { dataField: 'amountTotal', caption: 'Monto Total', dataType: 'number', format: 'currency', allowEditing: false },
        {
            dataField: 'state',
            caption: 'Estado',
            allowEditing: false,
            lookup: {
                dataSource: SALE_ORDER_STATES,
                valueExpr: 'id',
                displayExpr: 'name'
            }
        },
        { dataField: 'invoiceStatus', caption: 'Estado de Factura', allowEditing: false },
        { dataField: 'branchName', caption: 'Sucursal', allowEditing: false },
        { dataField: 'userName', caption: 'Usuario', allowEditing: false },
    ], []);

    const editing = useMemo(() => ({
        allowAdding: false,
        allowUpdating: false,
        allowDeleting: false,
        allowDetail: true,
        useIcons: true,
        onViewDetails: (data: any) => {
            window.open(`/sales/saleOrderDetail?id=${data.id}`, '_blank');
        }
    }), []);

    if (loading) {
        return null;
    }

    return (
        <div className="flex flex-col w-full h-full rounded-dx">
            <SaleOrdersFilters filters={filters} onChange={handleFiltersChange} />
            <GenericDataGrid
                ref={gridRef}
                gridId="saleorders-grid"
                keyExpr="id"
                dataSource={dataSource}
                remoteOperations={true}
                filterRow={false}
                headerFilter={false}
                searchPanel={{ visible: false }}
                sorting={{ mode: 'none' }}
                columns={columns}
                editing={editing}
                stateStoring={{
                    enabled: true,
                    type: "custom",
                    storageKey: "saleorders-grid",
                    customLoad,
                    customSave,
                }}
            />
        </div>
    );
};

export default SaleOrdersClient;
