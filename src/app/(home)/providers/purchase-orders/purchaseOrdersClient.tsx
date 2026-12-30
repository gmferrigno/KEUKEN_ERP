"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { GenericDataGrid, IGenericDataGridColumn, SelectBox } from "@repo/devextreme";
import CustomStore from "devextreme/data/custom_store";
import notify from "devextreme/ui/notify";
import { canDo, PERMISSIONS_CONSTANTS } from "@repo/access";
import { useAuth } from "@/contexts/AuthContext";
import { createGridStateStorage } from "@/lib/storage/gridStateStorage";
import { ApiError } from "@repo/erp-api-client";
import { purchaseOrdersService } from "@repo/erp-services/procurement/purchaseOrders.service";
import { providerService } from "@repo/erp-services/location_services/provider.service";
import { warehouseService } from "@repo/erp-services/warehouse/warehouse.service";
import {
    asString,
    formatDate,
    isEditableState,
    normalizeOrder,
    pickField,
    STATE_LOOKUP,
    stateLabel,
} from "./lib/poFields";
import PurchaseOrderFormModal from "./components/purchaseOrderFormModal";
import PurchaseOrderDetailModal from "./components/purchaseOrderDetailModal";

const { customLoad, customSave } = createGridStateStorage({
    gridId: "purchase-orders-grid",
});

const mapError = (error: unknown, fallback: string) => {
    if (error instanceof ApiError && error.message) return error.message;
    if (error instanceof Error && error.message) return error.message;
    return fallback;
};

const PurchaseOrdersClient = () => {
    const { token, currentCompany, permissions, isSuperAdmin } = useAuth();
    const gridRef = useRef<any>(null);
    const [refreshVersion, setRefreshVersion] = useState(0);
    const [supplierId, setSupplierId] = useState<string | undefined>();
    const [state, setState] = useState<string | undefined>();
    const [warehouseId, setWarehouseId] = useState<string | undefined>();

    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [isEditOpen, setIsEditOpen] = useState(false);
    const [isDetailOpen, setIsDetailOpen] = useState(false);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [editOrder, setEditOrder] = useState<Record<string, unknown> | null>(null);
    const [detailNonce, setDetailNonce] = useState(0);

    const canView = useMemo(() => {
        if (isSuperAdmin) return true;
        return permissions
            ? canDo("view", PERMISSIONS_CONSTANTS.viewInboundReceipts, permissions)
            : false;
    }, [permissions, isSuperAdmin]);

    const canModify = useMemo(() => {
        if (isSuperAdmin) return true;
        return permissions
            ? canDo("modify", PERMISSIONS_CONSTANTS.modifyInboundReceipts, permissions)
            : false;
    }, [permissions, isSuperAdmin]);

    const handleRefreshGrid = useCallback(() => {
        setRefreshVersion((v) => v + 1);
        gridRef.current?.refresh?.() ?? gridRef.current?.instance?.()?.refresh?.();
    }, []);

    const openDetail = useCallback((id: string) => {
        setSelectedId(id);
        setIsDetailOpen(true);
    }, []);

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

    const warehousesStore = useMemo(
        () =>
            new CustomStore({
                key: "id",
                load: async () => {
                    if (!token || !currentCompany?.id) return [];
                    const res = await warehouseService.getAll(token, currentCompany.id);
                    return (res as any).items || res || [];
                },
                byKey: async (key: string) => ({ id: key }),
            }),
        [token, currentCompany?.id]
    );

    const dataSource = useMemo(() => {
        return new CustomStore({
            key: "id",
            load: async (loadOptions: any) => {
                if (!token || !currentCompany?.id) return { data: [], totalCount: 0 };
                try {
                    const response = await purchaseOrdersService.getAll(
                        {
                            supplierId,
                            state,
                            warehouseId,
                            limit: loadOptions.take || 20,
                            offset: loadOptions.skip || 0,
                        },
                        token,
                        currentCompany.id
                    );
                    const data = (response.items || []).map((row) => {
                        const record = row as Record<string, unknown>;
                        const id = asString(pickField(record, "id", "order_id", "orderId"), "");
                        return { ...record, id };
                    });
                    return {
                        data,
                        totalCount: response.metadata.totalItems,
                    };
                } catch (error) {
                    notify(mapError(error, "Error al cargar órdenes de compra"), "error", 3000);
                    return { data: [], totalCount: 0 };
                }
            },
        });
    }, [token, currentCompany?.id, supplierId, state, warehouseId, refreshVersion]);

    const handleDelete = async (row: Record<string, unknown>) => {
        if (!token || !currentCompany?.id) return;
        const id = asString(pickField(row, "id"), "");
        const rowState = asString(pickField(row, "state", "status"), "").toLowerCase();
        if (!id || !isEditableState(rowState)) {
            notify("Solo se puede eliminar en borrador o enviada", "warning", 3000);
            return;
        }
        try {
            await purchaseOrdersService.delete(id, token, currentCompany.id);
            notify("Orden eliminada", "success", 2500);
            handleRefreshGrid();
        } catch (error) {
            notify(mapError(error, "No se pudo eliminar"), "error", 4000);
        }
    };

    const columns: IGenericDataGridColumn[] = useMemo(
        () => [
            { dataField: "id", caption: "ID", visible: false },
            {
                dataField: "name",
                caption: "OC",
                calculateCellValue: (row: Record<string, unknown>) =>
                    asString(pickField(row, "name"), asString(pickField(row, "id")).slice(0, 8)),
            },
            {
                dataField: "supplier_name",
                caption: "Proveedor",
                calculateCellValue: (row: Record<string, unknown>) =>
                    asString(
                        pickField(
                            row,
                            "supplier_name",
                            "supplierName",
                            "supplier_id",
                            "supplierId"
                        )
                    ),
            },
            {
                dataField: "state",
                caption: "Estado",
                calculateCellValue: (row: Record<string, unknown>) =>
                    stateLabel(pickField(row, "state", "status")),
                lookup: {
                    dataSource: STATE_LOOKUP,
                    valueExpr: "value",
                    displayExpr: "label",
                },
            },
            {
                dataField: "warehouse_name",
                caption: "Depósito",
                calculateCellValue: (row: Record<string, unknown>) =>
                    asString(
                        pickField(
                            row,
                            "warehouse_name",
                            "warehouseName",
                            "warehouse_id",
                            "warehouseId"
                        )
                    ),
            },
            {
                dataField: "currency_code",
                caption: "Moneda",
                calculateCellValue: (row: Record<string, unknown>) =>
                    asString(
                        pickField(
                            row,
                            "currency_code",
                            "currencyCode",
                            "currency_id",
                            "currencyId"
                        )
                    ),
                width: 100,
            },
            {
                dataField: "date_order",
                caption: "Fecha",
                calculateCellValue: (row: Record<string, unknown>) =>
                    formatDate(pickField(row, "date_order", "dateOrder", "created_at", "createdAt")),
                width: 120,
            },
        ],
        []
    );

    if (permissions && !canView) {
        return (
            <div className="flex items-center justify-center h-full text-sm text-main/60">
                No tenés permiso para ver órdenes de compra.
            </div>
        );
    }

    return (
        <div className="flex flex-col w-full h-full gap-2 overflow-hidden">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-1.5 shrink-0">
                <SelectBox
                    dataSource={suppliersStore}
                    valueExpr="id"
                    displayExpr="label"
                    value={supplierId ?? null}
                    onValueChanged={(e) => {
                        if (!e.event) return;
                        setSupplierId(e.value ? String(e.value) : undefined);
                        setRefreshVersion((v) => v + 1);
                    }}
                    placeholder="Filtrar proveedor"
                    searchEnabled
                    showClearButton
                    stylingMode="filled"
                    dropDownOptions={{ wrapperAttr: { class: "popup-menu-container" } }}
                />
                <SelectBox
                    dataSource={[{ value: "", label: "Todos los estados" }, ...STATE_LOOKUP]}
                    valueExpr="value"
                    displayExpr="label"
                    value={state ?? ""}
                    onValueChanged={(e) => {
                        if (!e.event) return;
                        setState(e.value ? String(e.value) : undefined);
                        setRefreshVersion((v) => v + 1);
                    }}
                    placeholder="Estado"
                    searchEnabled={false}
                    stylingMode="filled"
                />
                <SelectBox
                    dataSource={warehousesStore}
                    valueExpr="id"
                    displayExpr="name"
                    value={warehouseId ?? null}
                    onValueChanged={(e) => {
                        if (!e.event) return;
                        setWarehouseId(e.value ? String(e.value) : undefined);
                        setRefreshVersion((v) => v + 1);
                    }}
                    placeholder="Filtrar depósito"
                    searchEnabled
                    showClearButton
                    stylingMode="filled"
                    dropDownOptions={{ wrapperAttr: { class: "popup-menu-container" } }}
                />
            </div>

            <div className="flex-1 min-h-0 rounded-dx">
                <GenericDataGrid
                    ref={gridRef}
                    gridId="purchase-orders-grid"
                    keyExpr="id"
                    dataSource={dataSource}
                    remoteOperations={true}
                    columns={columns}
                    export={{ enabled: true, fileName: "OrdenesCompra" }}
                    onRowDblClick={(e) => {
                        const id = asString(pickField(e.data, "id"), "");
                        if (id) openDetail(id);
                    }}
                    editing={{
                        allowAdding: canModify,
                        allowUpdating: false,
                        allowDeleting: false,
                        useIcons: true,
                        onAdd: () => {
                            setEditOrder(null);
                            setIsCreateOpen(true);
                        },
                    }}
                    actions={[
                        {
                            icon: "eyeopen",
                            hint: "Ver detalle",
                            onClick: (data: Record<string, unknown>) => {
                                const id = asString(pickField(data, "id"), "");
                                if (id) openDetail(id);
                            },
                        },
                        {
                            icon: "edit",
                            hint: "Editar (borrador/enviada)",
                            visible: (data: Record<string, unknown>) =>
                                canModify &&
                                isEditableState(pickField(data, "state", "status")),
                            onClick: async (data: Record<string, unknown>) => {
                                if (!token || !currentCompany?.id || !canModify) return;
                                const id = asString(pickField(data, "id"), "");
                                if (!id) return;
                                try {
                                    const detail = await purchaseOrdersService.getById(
                                        id,
                                        token,
                                        currentCompany.id
                                    );
                                    const order = normalizeOrder(detail);
                                    if (!order) {
                                        notify("Detalle inválido", "error", 3000);
                                        return;
                                    }
                                    setEditOrder(order);
                                    setSelectedId(id);
                                    setIsEditOpen(true);
                                } catch (error) {
                                    notify(
                                        mapError(error, "Error al cargar para editar"),
                                        "error",
                                        3000
                                    );
                                }
                            },
                        },
                        {
                            icon: "trash",
                            hint: "Eliminar (borrador/enviada)",
                            visible: (data: Record<string, unknown>) =>
                                canModify &&
                                isEditableState(pickField(data, "state", "status")),
                            onClick: (data: Record<string, unknown>) => handleDelete(data),
                        },
                    ]}
                    stateStoring={{
                        enabled: true,
                        type: "custom",
                        storageKey: "purchase-orders-grid",
                        customLoad,
                        customSave,
                    }}
                />
            </div>

            <PurchaseOrderFormModal
                isOpen={isCreateOpen}
                mode="create"
                onClose={() => setIsCreateOpen(false)}
                onSuccess={(createdId) => {
                    handleRefreshGrid();
                    if (createdId) openDetail(createdId);
                }}
            />

            <PurchaseOrderFormModal
                isOpen={isEditOpen}
                mode="edit"
                order={editOrder}
                onClose={() => setIsEditOpen(false)}
                onHidden={() => setEditOrder(null)}
                onSuccess={() => {
                    handleRefreshGrid();
                    setDetailNonce((n) => n + 1);
                }}
            />

            <PurchaseOrderDetailModal
                isOpen={isDetailOpen}
                orderId={selectedId}
                refreshNonce={detailNonce}
                canModify={canModify}
                onClose={() => setIsDetailOpen(false)}
                onHidden={() => {
                    if (!isEditOpen) setSelectedId(null);
                }}
                onChanged={handleRefreshGrid}
                onEdit={(order) => {
                    if (!canModify) return;
                    setEditOrder(order);
                    setIsEditOpen(true);
                }}
            />
        </div>
    );
};

export default PurchaseOrdersClient;
