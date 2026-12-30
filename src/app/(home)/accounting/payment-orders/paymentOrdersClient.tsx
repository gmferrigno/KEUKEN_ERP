"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import {
    GenericDataGrid,
    IGenericDataGridColumn,
    SelectBox,
} from "@repo/devextreme";
import { GenericTabs, type ITabItem } from "@repo/custom-components";
import CustomStore from "devextreme/data/custom_store";
import notify from "devextreme/ui/notify";
import { canDo, PERMISSIONS_CONSTANTS } from "@repo/access";
import { useAuth } from "@/contexts/AuthContext";
import { createGridStateStorage } from "@/lib/storage/gridStateStorage";
import { ApiError } from "@repo/erp-api-client";
import { IFPaymentOrder } from "@repo/api-contracts/erp";
import { paymentOrdersService } from "@repo/erp-services/accountant/paymentOrders.service";
import { providerService } from "@repo/erp-services/location_services/provider.service";
import {
    asString,
    EDITABLE_STATES,
    formatDate,
    formatMoney,
    PO_STATE_LOOKUP,
    stateLabel,
} from "./lib/paymentOrderFields";
import AccountingPaymentMethodsPanel from "./components/accountingPaymentMethodsPanel";
import PaymentOrderFormModal from "./components/paymentOrderFormModal";
import PaymentOrderDetailModal from "./components/paymentOrderDetailModal";

const { customLoad, customSave } = createGridStateStorage({
    gridId: "payment-orders-grid",
});

const mapError = (error: unknown, fallback: string) => {
    if (error instanceof ApiError && error.message) return error.message;
    if (error instanceof Error && error.message) return error.message;
    return fallback;
};

const PaymentOrdersClient = () => {
    const { token, currentCompany, permissions, isSuperAdmin } = useAuth();
    const gridRef = useRef<any>(null);
    const [refreshVersion, setRefreshVersion] = useState(0);
    const [detailNonce, setDetailNonce] = useState(0);
    const [supplierId, setSupplierId] = useState<string | undefined>();
    const [state, setState] = useState<string | undefined>();

    const [createOpen, setCreateOpen] = useState(false);
    const [editOpen, setEditOpen] = useState(false);
    const [detailOpen, setDetailOpen] = useState(false);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [editOrder, setEditOrder] = useState<IFPaymentOrder | null>(null);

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

    const handleRefresh = useCallback(() => {
        setRefreshVersion((v) => v + 1);
        gridRef.current?.refresh?.() ?? gridRef.current?.instance?.()?.refresh?.();
    }, []);

    const openDetail = useCallback((id: string) => {
        setSelectedId(id);
        setDetailOpen(true);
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

    const dataSource = useMemo(() => {
        return new CustomStore({
            key: "id",
            load: async (loadOptions: any) => {
                if (!token || !currentCompany?.id) return { data: [], totalCount: 0 };
                try {
                    const response = await paymentOrdersService.getAll(
                        {
                            supplierId,
                            state,
                            limit: loadOptions.take || 20,
                            offset: loadOptions.skip || 0,
                        },
                        token,
                        currentCompany.id
                    );
                    return {
                        data: response.items || [],
                        totalCount: response.total ?? response.items?.length ?? 0,
                    };
                } catch (error) {
                    notify(
                        mapError(error, "Error al cargar órdenes de pago"),
                        "error",
                        3000
                    );
                    return { data: [], totalCount: 0 };
                }
            },
        });
    }, [token, currentCompany?.id, supplierId, state, refreshVersion]);

    const columns: IGenericDataGridColumn[] = useMemo(
        () => [
            { dataField: "id", caption: "ID", visible: false },
            {
                dataField: "reference",
                caption: "Referencia",
                calculateCellValue: (row: IFPaymentOrder) =>
                    asString(row.reference, row.id.slice(0, 8)),
            },
            {
                dataField: "supplierId",
                caption: "Proveedor",
            },
            {
                dataField: "state",
                caption: "Estado",
                calculateCellValue: (row: IFPaymentOrder) => stateLabel(row.state),
                lookup: {
                    dataSource: PO_STATE_LOOKUP,
                    valueExpr: "value",
                    displayExpr: "label",
                },
            },
            {
                dataField: "totalLines",
                caption: "Líneas",
                calculateCellValue: (row: IFPaymentOrder) =>
                    formatMoney(row.totalLines),
                width: 120,
            },
            {
                dataField: "totalMeans",
                caption: "Medios",
                calculateCellValue: (row: IFPaymentOrder) =>
                    formatMoney(row.totalMeans),
                width: 120,
            },
            {
                dataField: "totalWithholdings",
                caption: "Retenciones",
                calculateCellValue: (row: IFPaymentOrder) =>
                    formatMoney(row.totalWithholdings),
                width: 120,
            },
            {
                dataField: "createdAt",
                caption: "Creada",
                calculateCellValue: (row: IFPaymentOrder) =>
                    formatDate(row.createdAt),
                width: 110,
            },
        ],
        []
    );

    const ordersTab = (
        <div className="flex flex-col w-full h-full gap-2 overflow-hidden p-1">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 shrink-0">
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
                    height={32}
                    dropDownOptions={{
                        wrapperAttr: { class: "popup-menu-container" },
                    }}
                />
                <SelectBox
                    dataSource={[
                        { value: "", label: "Todos los estados" },
                        ...PO_STATE_LOOKUP,
                    ]}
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
                    height={32}
                />
            </div>

            <div className="flex-1 min-h-0">
                <GenericDataGrid
                    ref={gridRef}
                    gridId="payment-orders-grid"
                    keyExpr="id"
                    dataSource={dataSource}
                    remoteOperations={true}
                    columns={columns}
                    export={{ enabled: true, fileName: "OrdenesPago" }}
                    onRowDblClick={(e) => {
                        if (e.data?.id) openDetail(String(e.data.id));
                    }}
                    editing={{
                        allowAdding: canModify,
                        allowUpdating: false,
                        allowDeleting: false,
                        useIcons: true,
                        onAdd: () => {
                            setEditOrder(null);
                            setCreateOpen(true);
                        },
                    }}
                    actions={[
                        {
                            icon: "eyeopen",
                            hint: "Ver detalle",
                            onClick: (data: IFPaymentOrder) => openDetail(data.id),
                        },
                        {
                            icon: "edit",
                            hint: "Editar (borrador)",
                            visible: (data: IFPaymentOrder) =>
                                canModify &&
                                EDITABLE_STATES.has(
                                    String(data.state || "").toLowerCase()
                                ),
                            onClick: async (data: IFPaymentOrder) => {
                                if (!token || !currentCompany?.id || !canModify)
                                    return;
                                try {
                                    const detail = await paymentOrdersService.getById(
                                        data.id,
                                        token,
                                        currentCompany.id
                                    );
                                    setEditOrder(detail);
                                    setSelectedId(detail.id);
                                    setEditOpen(true);
                                } catch (error) {
                                    notify(
                                        mapError(error, "Error al cargar para editar"),
                                        "error",
                                        3000
                                    );
                                }
                            },
                        },
                    ]}
                    stateStoring={{
                        enabled: true,
                        type: "custom",
                        storageKey: "payment-orders-grid",
                        customLoad,
                        customSave,
                    }}
                />
            </div>
        </div>
    );

    const tabs: ITabItem[] = [
        { id: "orders", label: "Órdenes", content: ordersTab },
        {
            id: "methods",
            label: "Medios contables",
            content: <AccountingPaymentMethodsPanel canModify={canModify} />,
        },
    ];

    if (permissions && !canView) {
        return (
            <div className="flex items-center justify-center h-full text-sm text-main/60">
                No tenés permiso para ver órdenes de pago.
            </div>
        );
    }

    return (
        <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
            <GenericTabs
                tabs={tabs}
                variant="folder"
                defaultTabId="orders"
                keepMounted
                containerClassName="flex flex-col w-full flex-1 min-h-0"
                contentClassName="flex-1 min-h-0 overflow-hidden flex flex-col relative bg-primary-500 border border-main/20 p-1"
            />

            <PaymentOrderFormModal
                isOpen={createOpen}
                mode="create"
                onClose={() => setCreateOpen(false)}
                onSuccess={(id) => {
                    handleRefresh();
                    if (id) openDetail(id);
                }}
            />

            <PaymentOrderFormModal
                isOpen={editOpen}
                mode="edit"
                order={editOrder}
                onClose={() => setEditOpen(false)}
                onSuccess={() => {
                    handleRefresh();
                    setDetailNonce((n) => n + 1);
                }}
            />

            <PaymentOrderDetailModal
                isOpen={detailOpen}
                orderId={selectedId}
                refreshNonce={detailNonce}
                canModify={canModify}
                onClose={() => setDetailOpen(false)}
                onChanged={handleRefresh}
                onEdit={(order) => {
                    setEditOrder(order);
                    setEditOpen(true);
                }}
            />
        </div>
    );
};

export default PaymentOrdersClient;
