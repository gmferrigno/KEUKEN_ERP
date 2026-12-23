"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CustomStore from "devextreme/data/custom_store";
import { CheckBox } from "devextreme-react/check-box";
import notify from "devextreme/ui/notify";
import { canDo } from "@repo/access";
import { useRecovery } from "@repo/recovery";
import { GenericDataGrid, IGenericDataGridColumn } from "@repo/devextreme";
import type {
    IFCustomerCluster,
    IFDiscountDefinition,
    IFItemCluster,
} from "@repo/api-contracts/erp";
import { discountDefinitionsService } from "@repo/erp-services/priceLists/discountDefinitions.service";
import { customerClustersService } from "@repo/erp-services/audiences/customerClusters.service";
import { itemClustersService } from "@repo/erp-services/audiences/itemClusters.service";
import { useAuth } from "@/contexts/AuthContext";
import { createGridStateStorage } from "@/lib/storage/gridStateStorage";
import DiscountDefinitionModal from "./components/actions/discountDefinitionModal";

const { customLoad, customSave } = createGridStateStorage({
    gridId: "discount-definitions-grid",
});

const SCOPE_LABELS: Record<string, string> = {
    line: "En línea",
    footer: "Al pie",
};

const DiscountDefinitionsClient = () => {
    const { recoveryVisibility } = useRecovery();
    const { token, permissions, loading, currentCompany, isSuperAdmin } = useAuth();
    const gridRef = useRef<any>(null);

    const [refreshVersion, setRefreshVersion] = useState(0);
    const [onlyActive, setOnlyActive] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [selectedItem, setSelectedItem] = useState<IFDiscountDefinition | null>(
        null
    );
    const [customerClusters, setCustomerClusters] = useState<IFCustomerCluster[]>([]);
    const [itemClusters, setItemClusters] = useState<IFItemCluster[]>([]);

    useEffect(() => {
        if (!token || !currentCompany?.id) return;
        let cancelled = false;

        Promise.all([
            customerClustersService.getAll(200, 0, token, currentCompany.id, true),
            itemClustersService.getAll(200, 0, token, currentCompany.id, true),
        ])
            .then(([custRes, itemRes]) => {
                if (cancelled) return;
                setCustomerClusters(custRes.items || []);
                setItemClusters(itemRes.items || []);
            })
            .catch(() => {
                if (cancelled) return;
                setCustomerClusters([]);
                setItemClusters([]);
            });

        return () => {
            cancelled = true;
        };
    }, [token, currentCompany?.id]);

    const canView = useMemo(() => {
        if (isSuperAdmin) return true;
        return permissions
            ? canDo("view", ["commercialPriceLists"], permissions)
            : false;
    }, [permissions, isSuperAdmin]);

    const canModify = useMemo(() => {
        if (isSuperAdmin) return true;
        return permissions
            ? canDo("modify", ["commercialPriceLists"], permissions)
            : false;
    }, [permissions, isSuperAdmin]);

    const dataSource = useMemo(() => {
        return new CustomStore({
            key: "id",
            load: async (loadOptions) => {
                if (!currentCompany?.id || !token) {
                    return { data: [], totalCount: 0 };
                }
                try {
                    const skip = loadOptions.skip || 0;
                    const take = loadOptions.take || 50;
                    const response = await discountDefinitionsService.getAll(
                        {
                            companyId: currentCompany.id,
                            limit: take,
                            offset: skip,
                            active: onlyActive ? true : undefined,
                        },
                        token
                    );
                    return {
                        data: response.items,
                        totalCount: response.metadata.totalItems,
                    };
                } catch (error: any) {
                    console.error("Error loading discount definitions:", error);
                    notify(
                        error instanceof Error && error.message
                            ? error.message
                            : "No se pudieron cargar las definiciones de descuento",
                        "error",
                        3000
                    );
                    return { data: [], totalCount: 0 };
                }
            },
        });
    }, [currentCompany?.id, onlyActive, refreshVersion, token]);

    const handleToggleActive = useCallback(
        async (row: IFDiscountDefinition) => {
            if (!token || !currentCompany?.id) return;
            try {
                await discountDefinitionsService.update(
                    row.id,
                    { active: !row.active },
                    token,
                    currentCompany.id
                );
                notify(
                    row.active ? "Definición desactivada" : "Definición activada",
                    "success",
                    2500
                );
                setRefreshVersion((prev) => prev + 1);
                gridRef.current?.instance?.refresh?.() ?? gridRef.current?.refresh?.();
            } catch (error: any) {
                notify(
                    error instanceof Error && error.message
                        ? error.message
                        : "No se pudo cambiar el estado",
                    "error",
                    3500
                );
            }
        },
        [currentCompany?.id, token]
    );

    const actions = useMemo(
        () => [
            {
                icon: "edit",
                hint: "Editar",
                onClick: (data: IFDiscountDefinition) => {
                    setSelectedItem(data);
                    setIsModalOpen(true);
                },
                visible: () => canModify,
            },
            {
                icon: "refresh",
                hint: "Activar / Desactivar",
                onClick: (data: IFDiscountDefinition) => void handleToggleActive(data),
                visible: () => canModify,
            },
        ],
        [canModify, handleToggleActive]
    );

    const clusterLabel = useCallback(
        (id: string | null | undefined, list: Array<{ id: string; name: string }>) => {
            if (!id) return "Todos";
            return list.find((c) => c.id === id)?.name || id;
        },
        []
    );

    const columns: IGenericDataGridColumn[] = useMemo(
        () => [
            { dataField: "id", caption: "ID", visible: false },
            {
                dataField: "active",
                caption: "Activa",
                width: 90,
                alignment: "center",
                cellRender: (cellData: any) => (
                    <div className="flex justify-center items-center h-full">
                        <CheckBox value={cellData.value} readOnly />
                    </div>
                ),
            },
            { dataField: "code", caption: "Código", width: 170 },
            { dataField: "name", caption: "Nombre" },
            {
                dataField: "displayName",
                caption: "Etiqueta Comprobante",
                calculateDisplayValue: (row: IFDiscountDefinition) =>
                    row.displayName || "—",
            },
            {
                dataField: "displayScope",
                caption: "Exposición",
                width: 120,
                calculateDisplayValue: (row: IFDiscountDefinition) =>
                    SCOPE_LABELS[row.displayScope] || row.displayScope,
            },
            {
                dataField: "aggregationGroup",
                caption: "Grupo Agregación",
                calculateDisplayValue: (row: IFDiscountDefinition) =>
                    row.aggregationGroup || "—",
            },
            {
                dataField: "isCumulative",
                caption: "Acumulable",
                width: 110,
                alignment: "center",
                cellRender: (cellData: any) => (
                    <div className="flex justify-center items-center h-full">
                        <CheckBox value={cellData.value} readOnly />
                    </div>
                ),
            },
            {
                dataField: "exclusionTags",
                caption: "Tags Exclusión",
                calculateDisplayValue: (row: IFDiscountDefinition) =>
                    row.exclusionTags?.length ? row.exclusionTags.join(", ") : "—",
            },
            {
                dataField: "audienceCustomerClusterId",
                caption: "Clúster Clientes",
                calculateDisplayValue: (row: IFDiscountDefinition) =>
                    clusterLabel(row.audienceCustomerClusterId, customerClusters),
            },
            {
                dataField: "audienceItemClusterId",
                caption: "Clúster Artículos",
                calculateDisplayValue: (row: IFDiscountDefinition) =>
                    clusterLabel(row.audienceItemClusterId, itemClusters),
            },
        ],
        [clusterLabel, customerClusters, itemClusters]
    );

    if (loading) return null;

    if (permissions && !canView) {
        return (
            <div className="flex flex-col items-center justify-center h-full w-full gap-y-5">
                <i className="dx-icon-eyeclose !text-[200px] !text-focus-500/20" />
                <p className="text-2xl font-bold text-main/60">
                    No tienes permiso para acceder a esta página
                </p>
            </div>
        );
    }

    return (
        <div className="flex flex-col w-full h-full gap-y-2 rounded-dx">
            <div className="flex items-center justify-end px-2">
                <CheckBox
                    value={onlyActive}
                    onValueChanged={(e) => setOnlyActive(Boolean(e.value))}
                    text="Mostrar solo activas"
                />
            </div>

            <div className="flex-1 min-h-0">
                <GenericDataGrid
                    recoveryVisibility={recoveryVisibility}
                    ref={gridRef}
                    gridId="discount-definitions-grid"
                    keyExpr="id"
                    dataSource={dataSource}
                    remoteOperations={{ paging: true, filtering: false, sorting: false }}
                    columns={columns}
                    actions={actions}
                    editing={{
                        allowAdding: canModify,
                        allowUpdating: false,
                        allowDeleting: false,
                        useIcons: true,
                        onAdd: () => {
                            setSelectedItem(null);
                            setIsModalOpen(true);
                        },
                    }}
                    noDataText="No se encontraron definiciones de descuento"
                    paging={{ enabled: true, pageSize: 50, pageSizes: [20, 50, 100] }}
                    searchPanel={{
                        visible: true,
                        width: 320,
                        placeholder: "Buscar definiciones...",
                    }}
                    export={{
                        enabled: true,
                        fileName: "DefinicionesDeDescuento",
                        formats: ["xlsx"],
                    }}
                    stateStoring={{
                        enabled: true,
                        type: "custom",
                        storageKey: "discount-definitions-grid",
                        customLoad,
                        customSave,
                    }}
                />
            </div>

            <DiscountDefinitionModal
                isOpen={isModalOpen}
                initialData={selectedItem}
                onClose={() => setIsModalOpen(false)}
                onHidden={() => setSelectedItem(null)}
                onSuccess={() => {
                    setRefreshVersion((prev) => prev + 1);
                    gridRef.current?.instance?.refresh?.() ??
                        gridRef.current?.refresh?.();
                }}
            />
        </div>
    );
};

export default DiscountDefinitionsClient;
