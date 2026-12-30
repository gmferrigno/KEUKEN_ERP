"use client";

import { useRecovery, RECOVERY_ENTITIES } from "@repo/recovery";
import PERMISSIONS_CONSTANTS from "@repo/access";
import { canDo } from "@repo/access";
import { commonService } from "@repo/erp-services/common.service";
import { countriesService } from "@repo/erp-services/location_services/countries.service";
import { statesService } from "@repo/erp-services/location_services/states.service";
import { citiesService } from "@repo/erp-services/location_services/cities.service";
import { currenciesService } from "@repo/erp-services/payments_services/currencies.service";
import {
    IFCitie,
    IFCountry,
    IFCurrency,
    IFState,
} from "@repo/api-contracts/erp";
import { confirmDelete, GenericDataGrid, IGenericDataGridColumn } from "@repo/devextreme";
import { useAuth } from "@/contexts/AuthContext";
import { createGridStateStorage } from "@/lib/storage/gridStateStorage";
import Splitter, { Item as SplitterItem } from "devextreme-react/splitter";
import { CheckBox } from "devextreme-react/check-box";
import notify from "devextreme/ui/notify";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CountryCreationModal from "../components/actions/countryCreation";
import StateCreationModal from "../components/actions/stateCreation";
import CityCreationModal from "../components/actions/cityCreation";
import GeoTreeView from "./treeView";
import {
    GeoNode,
    toCityNode,
    toCountryNode,
    toStateNode,
} from "./types";

const { customLoad: countriesLoad, customSave: countriesSave } =
    createGridStateStorage({ gridId: "geography-countries-grid" });
const { customLoad: statesLoad, customSave: statesSave } = createGridStateStorage({
    gridId: "geography-states-grid",
});
const { customLoad: citiesLoad, customSave: citiesSave } = createGridStateStorage({
    gridId: "geography-cities-grid",
});

type ModalKind = "country" | "state" | "city" | null;

const GeographyClient = () => {
    const { token, permissions, loading, includeInactive, isSuperAdmin } = useAuth();
    const { isRecoveryMode, canRestore, recoveryVisibility } = useRecovery();
    const gridRef = useRef<any>(null);

    const [countries, setCountries] = useState<IFCountry[]>([]);
    const [statesByCountryCode, setStatesByCountryCode] = useState<
        Record<string, IFState[]>
    >({});
    const [citiesByStateId, setCitiesByStateId] = useState<Record<string, IFCitie[]>>(
        {}
    );
    const [loadingIds, setLoadingIds] = useState<Record<string, boolean>>({});
    const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
    const [selectedNode, setSelectedNode] = useState<GeoNode | null>(null);
    const [currencies, setCurrencies] = useState<IFCurrency[]>([]);
    const [refreshVersion, setRefreshVersion] = useState(0);

    const [modalKind, setModalKind] = useState<ModalKind>(null);
    const [modalInitial, setModalInitial] = useState<any>(null);

    const canView = useMemo(() => {
        if (isSuperAdmin) return true;
        return permissions
            ? canDo("view", ["countries", "states", "cities"], permissions)
            : false;
    }, [permissions, isSuperAdmin]);

    const canModifyCountries = useMemo(() => {
        if (isSuperAdmin) return true;
        return permissions
            ? canDo("modify", PERMISSIONS_CONSTANTS.modifyCountries, permissions)
            : false;
    }, [permissions, isSuperAdmin]);

    const canModifyStates = useMemo(() => {
        if (isSuperAdmin) return true;
        return permissions
            ? canDo("modify", PERMISSIONS_CONSTANTS.modifyStates, permissions)
            : false;
    }, [permissions, isSuperAdmin]);

    const canModifyCities = useMemo(() => {
        if (isSuperAdmin) return true;
        return permissions
            ? canDo("modify", PERMISSIONS_CONSTANTS.modifyCities, permissions)
            : false;
    }, [permissions, isSuperAdmin]);

    const gridLevel: "country" | "state" | "city" = useMemo(() => {
        if (!selectedNode) return "country";
        if (selectedNode.kind === "country") return "state";
        return "city";
    }, [selectedNode]);

    const canModifyLevel =
        gridLevel === "country"
            ? canModifyCountries
            : gridLevel === "state"
              ? canModifyStates
              : canModifyCities;

    const refreshAll = useCallback(() => {
        setRefreshVersion((v) => v + 1);
    }, []);

    useEffect(() => {
        if (!token) return;
        currenciesService
            .getAll(token, false, true)
            .then((res) => setCurrencies(res.items))
            .catch(() => setCurrencies([]));
    }, [token]);

    useEffect(() => {
        if (!token) return;
        let cancelled = false;
        (async () => {
            try {
                const res = await countriesService.getAll(token, includeInactive);
                if (cancelled) return;
                setCountries(res.items);
                setSelectedNode((prev) => {
                    if (!prev) return null;
                    if (prev.kind === "country") {
                        const found = res.items.find((c) => c.id === prev.id);
                        return found ? toCountryNode(found) : null;
                    }
                    return prev;
                });
            } catch (error: any) {
                notify(error?.message || "Error al cargar países", "error", 3000);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [token, includeInactive, isRecoveryMode, recoveryVisibility, refreshVersion]);

    const loadStatesForCountry = useCallback(
        async (country: { id: string; code: string }) => {
            const { id, code } = country;
            if (!token || !code) return;
            if (statesByCountryCode[code]) return;

            setLoadingIds((prev) => ({ ...prev, [id]: true }));
            try {
                const res = await statesService.getAll(token, code, includeInactive);
                setStatesByCountryCode((prev) => ({ ...prev, [code]: res.items }));
            } catch (error: any) {
                notify(error?.message || "Error al cargar provincias", "error", 3000);
            } finally {
                setLoadingIds((prev) => ({ ...prev, [id]: false }));
            }
        },
        [token, includeInactive, statesByCountryCode]
    );

    const loadCitiesForState = useCallback(
        async (state: { id: string }) => {
            const { id } = state;
            if (!token || !id) return;
            if (citiesByStateId[id]) return;

            setLoadingIds((prev) => ({ ...prev, [id]: true }));
            try {
                const res = await citiesService.getAll(token, id, includeInactive);
                setCitiesByStateId((prev) => ({ ...prev, [id]: res.items }));
            } catch (error: any) {
                notify(error?.message || "Error al cargar ciudades", "error", 3000);
            } finally {
                setLoadingIds((prev) => ({ ...prev, [id]: false }));
            }
        },
        [token, includeInactive, citiesByStateId]
    );

    const invalidateAfterMutation = useCallback(
        async (scope: {
            countryCode?: string | null;
            stateId?: string | null;
            reloadCountries?: boolean;
        }) => {
            if (scope.reloadCountries) {
                refreshAll();
            }
            if (scope.countryCode) {
                setStatesByCountryCode((prev) => {
                    const next = { ...prev };
                    delete next[scope.countryCode!];
                    return next;
                });
                const country = countries.find((c) => c.code === scope.countryCode);
                if (country) {
                    await loadStatesForCountry(country);
                }
            }
            if (scope.stateId) {
                setCitiesByStateId((prev) => {
                    const next = { ...prev };
                    delete next[scope.stateId!];
                    return next;
                });
                const allStates = Object.values(statesByCountryCode).flat();
                const state = allStates.find((s) => s.id === scope.stateId);
                if (state) {
                    await loadCitiesForState(state);
                }
            }
        },
        [
            countries,
            loadCitiesForState,
            loadStatesForCountry,
            refreshAll,
            statesByCountryCode,
        ]
    );

    useEffect(() => {
        if (!selectedNode) return;
        if (selectedNode.kind === "country") {
            void loadStatesForCountry(selectedNode);
        } else if (selectedNode.kind === "state") {
            void loadCitiesForState(selectedNode);
        } else if (selectedNode.kind === "city") {
            void loadCitiesForState({ id: selectedNode.stateId });
        }
    }, [selectedNode, loadStatesForCountry, loadCitiesForState]);

    const countryNodes = useMemo(
        () => countries.map(toCountryNode),
        [countries]
    );

    const getChildren = useCallback(
        (node: GeoNode): GeoNode[] => {
            if (node.kind === "country") {
                const states = statesByCountryCode[node.code] || [];
                return states
                    .map(toStateNode)
                    .sort((a, b) =>
                        (a.code || a.name).localeCompare(b.code || b.name, "es", {
                            sensitivity: "base",
                        })
                    );
            }
            if (node.kind === "state") {
                const cities = citiesByStateId[node.id] || [];
                return cities
                    .map(toCityNode)
                    .sort((a, b) =>
                        (a.code || a.name).localeCompare(b.code || b.name, "es", {
                            sensitivity: "base",
                        })
                    );
            }
            return [];
        },
        [statesByCountryCode, citiesByStateId]
    );

    const ancestorIds = useMemo(() => {
        if (!selectedNode) return [];
        if (selectedNode.kind === "country") return [];
        if (selectedNode.kind === "state") {
            const country = countries.find((c) => c.code === selectedNode.countryCode);
            return country ? [country.id] : [];
        }
        const stateLists = Object.values(statesByCountryCode).flat();
        const state = stateLists.find((s) => s.id === selectedNode.stateId);
        const country = state
            ? countries.find((c) => c.code === state.countryCode)
            : countries.find((c) => c.code === selectedNode.countryCode);
        return [country?.id, state?.id].filter(Boolean) as string[];
    }, [selectedNode, countries, statesByCountryCode]);

    const handleExpand = useCallback(
        (node: GeoNode) => {
            if (node.kind === "country") void loadStatesForCountry(node);
            if (node.kind === "state") void loadCitiesForState(node);
        },
        [loadCitiesForState, loadStatesForCountry]
    );

    const gridData = useMemo(() => {
        if (!selectedNode) return countries;
        if (selectedNode.kind === "country") {
            return statesByCountryCode[selectedNode.code] || [];
        }
        const stateId =
            selectedNode.kind === "state"
                ? selectedNode.id
                : selectedNode.stateId;
        return citiesByStateId[stateId] || [];
    }, [selectedNode, countries, statesByCountryCode, citiesByStateId]);

    const gridTitle = useMemo(() => {
        if (!selectedNode) return "Países";
        if (selectedNode.kind === "country") {
            return `Provincias de ${selectedNode.name}`;
        }
        if (selectedNode.kind === "state") {
            return `Ciudades de ${selectedNode.name}`;
        }
        const stateLists = Object.values(statesByCountryCode).flat();
        const state = stateLists.find((s) => s.id === selectedNode.stateId);
        return state
            ? `Ciudades de ${state.name}`
            : `Ciudades (${selectedNode.countryCode})`;
    }, [selectedNode, statesByCountryCode]);

    const unitLabel =
        gridLevel === "country"
            ? gridData.length === 1
                ? "país"
                : "países"
            : gridLevel === "state"
              ? gridData.length === 1
                  ? "provincia"
                  : "provincias"
              : gridData.length === 1
                ? "ciudad"
                : "ciudades";

    const handleDelete = useCallback(
        async (data: any) => {
            const confirmed = await confirmDelete({
                title:
                    gridLevel === "country"
                        ? "Eliminar país"
                        : gridLevel === "state"
                          ? "Eliminar provincia"
                          : "Eliminar ciudad",
                itemLabel:
                    gridLevel === "country"
                        ? "el país"
                        : gridLevel === "state"
                          ? "la provincia"
                          : "la ciudad",
                itemName: data?.name || data?.code,
            });
            if (!confirmed) return;

            try {
                if (gridLevel === "country") {
                    await countriesService.delete(data.id, token);
                    notify("País eliminado", "success", 2500);
                    setSelectedNode((prev) =>
                        prev?.id === data.id ? null : prev
                    );
                    refreshAll();
                } else if (gridLevel === "state") {
                    await statesService.delete(data.id, token);
                    notify("Provincia eliminada", "success", 2500);
                    const countryCode =
                        data.countryCode ||
                        (selectedNode?.kind === "country"
                            ? selectedNode.code
                            : undefined);
                    await invalidateAfterMutation({ countryCode });
                    setSelectedNode((prev) => {
                        if (!prev || prev.id !== data.id || prev.kind !== "state") {
                            return prev;
                        }
                        const country = countries.find(
                            (c) => c.code === data.countryCode
                        );
                        return country ? toCountryNode(country) : null;
                    });
                } else {
                    await citiesService.delete(data.id, token);
                    notify("Ciudad eliminada", "success", 2500);
                    const stateId =
                        data.stateId ||
                        (selectedNode?.kind === "state"
                            ? selectedNode.id
                            : selectedNode?.kind === "city"
                              ? selectedNode.stateId
                              : null);
                    await invalidateAfterMutation({ stateId });
                }
            } catch (error: any) {
                notify(error?.message || "No se pudo eliminar", "error", 3000);
            }
        },
        [
            countries,
            gridLevel,
            invalidateAfterMutation,
            refreshAll,
            selectedNode,
            token,
        ]
    );

    const handleRestore = useCallback(
        async (data: any) => {
            try {
                const entity =
                    gridLevel === "country"
                        ? RECOVERY_ENTITIES.COUNTRIES
                        : gridLevel === "state"
                          ? RECOVERY_ENTITIES.STATES
                          : RECOVERY_ENTITIES.CITIES;
                await commonService.restore(entity.schema, entity.table, data.id, token);
                notify("Registro restaurado", "success", 2500);
                if (gridLevel === "country") refreshAll();
                else if (gridLevel === "state") {
                    await invalidateAfterMutation({
                        countryCode:
                            data.countryCode ||
                            (selectedNode?.kind === "country"
                                ? selectedNode.code
                                : undefined),
                    });
                } else {
                    await invalidateAfterMutation({
                        stateId:
                            data.stateId ||
                            (selectedNode?.kind === "state"
                                ? selectedNode.id
                                : selectedNode?.kind === "city"
                                  ? selectedNode.stateId
                                  : undefined),
                    });
                }
            } catch (error: any) {
                notify(error?.message || "No se pudo restaurar", "error", 3000);
            }
        },
        [gridLevel, invalidateAfterMutation, refreshAll, selectedNode, token]
    );

    const actions = useMemo(
        () => [
            {
                icon: "edit",
                hint: "Editar",
                onClick: (data: any) => {
                    setModalInitial(data);
                    setModalKind(gridLevel);
                },
                visible: () => !isRecoveryMode && canModifyLevel,
            },
            {
                icon: "trash",
                hint: "Eliminar",
                onClick: (data: any) => handleDelete(data),
                visible: (e: any) =>
                    !isRecoveryMode && (e.active ?? true) && canModifyLevel,
            },
            {
                icon: "revert",
                hint: "Restaurar",
                onClick: (data: any) => handleRestore(data),
                visible: () => isRecoveryMode && canRestore,
            },
        ],
        [
            canModifyLevel,
            canRestore,
            gridLevel,
            handleDelete,
            handleRestore,
            isRecoveryMode,
        ]
    );

    const columns: IGenericDataGridColumn[] = useMemo(() => {
        const activeCol: IGenericDataGridColumn = {
            dataField: "active",
            caption: "Activo",
            width: 100,
            alignment: "center",
            visible: includeInactive,
            cellRender: (cellData: any) => (
                <div className="flex justify-center items-center h-full">
                    <CheckBox value={cellData.value} readOnly />
                </div>
            ),
        };

        const recoveryCols: IGenericDataGridColumn[] = isRecoveryMode
            ? [
                  {
                      dataField: "deletedAt",
                      caption: "Fecha Eliminación",
                      dataType: "datetime",
                      format: "dd/MM/yyyy HH:mm",
                      width: 160,
                  },
                  {
                      dataField: "deletedByName",
                      caption: "Eliminado Por",
                      width: 150,
                  },
              ]
            : [];

        if (gridLevel === "country") {
            return [
                { dataField: "id", caption: "ID", visible: false },
                { dataField: "code", caption: "Código", width: 100 },
                { dataField: "name", caption: "Nombre" },
                {
                    dataField: "currencyId",
                    caption: "Moneda",
                    lookup: {
                        dataSource: currencies,
                        valueExpr: "id",
                        displayExpr: (item: IFCurrency) =>
                            item ? `${item.name} (${item.symbol})` : "",
                    },
                },
                {
                    dataField: "phoneCode",
                    caption: "Código telefónico",
                    dataType: "number",
                    width: 120,
                },
                activeCol,
                ...recoveryCols,
            ];
        }

        if (gridLevel === "state") {
            return [
                { dataField: "id", caption: "ID", visible: false },
                { dataField: "countryCode", caption: "País", width: 80 },
                { dataField: "code", caption: "Código" },
                { dataField: "name", caption: "Nombre" },
                activeCol,
                ...recoveryCols,
            ];
        }

        return [
            { dataField: "id", caption: "ID", visible: false },
            { dataField: "countryCode", caption: "País", width: 80 },
            { dataField: "stateCode", caption: "Provincia", width: 80 },
            { dataField: "code", caption: "Código" },
            { dataField: "name", caption: "Nombre" },
            activeCol,
            ...recoveryCols,
        ];
    }, [currencies, gridLevel, includeInactive, isRecoveryMode]);

    const handleRowDblClick = useCallback(
        (e: any) => {
            const row = e?.data;
            if (!row?.id) return;
            if (gridLevel === "country") {
                const node = toCountryNode(row as IFCountry);
                setSelectedNode(node);
                setCollapsedIds((prev) => ({ ...prev, [node.id]: false }));
                void loadStatesForCountry(node);
            } else if (gridLevel === "state") {
                const node = toStateNode(row as IFState);
                setSelectedNode(node);
                setCollapsedIds((prev) => ({ ...prev, [node.id]: false }));
                void loadCitiesForState(node);
            }
        },
        [gridLevel, loadCitiesForState, loadStatesForCountry]
    );

    const handleAdd = useCallback(() => {
        setModalInitial(null);
        setModalKind(gridLevel);
    }, [gridLevel]);

    const handleModalSuccess = useCallback(async () => {
        if (modalKind === "country") {
            refreshAll();
        } else if (modalKind === "state") {
            const code =
                selectedNode?.kind === "country"
                    ? selectedNode.code
                    : modalInitial?.countryCode;
            await invalidateAfterMutation({ countryCode: code });
        } else if (modalKind === "city") {
            const stateId =
                selectedNode?.kind === "state"
                    ? selectedNode.id
                    : selectedNode?.kind === "city"
                      ? selectedNode.stateId
                      : modalInitial?.stateId;
            await invalidateAfterMutation({ stateId });
        }
    }, [
        invalidateAfterMutation,
        modalInitial,
        modalKind,
        refreshAll,
        selectedNode,
    ]);

    const defaultCountryForState =
        selectedNode?.kind === "country"
            ? selectedNode
            : selectedNode?.kind === "state"
              ? {
                    id: selectedNode.countryId,
                    code: selectedNode.countryCode,
                }
              : null;

    const defaultStateIdForCity =
        selectedNode?.kind === "state"
            ? selectedNode.id
            : selectedNode?.kind === "city"
              ? selectedNode.stateId
              : null;

    const stateStoring =
        gridLevel === "country"
            ? {
                  enabled: true,
                  type: "custom" as const,
                  storageKey: "geography-countries-grid",
                  customLoad: countriesLoad,
                  customSave: countriesSave,
              }
            : gridLevel === "state"
              ? {
                    enabled: true,
                    type: "custom" as const,
                    storageKey: "geography-states-grid",
                    customLoad: statesLoad,
                    customSave: statesSave,
                }
              : {
                    enabled: true,
                    type: "custom" as const,
                    storageKey: "geography-cities-grid",
                    customLoad: citiesLoad,
                    customSave: citiesSave,
                };

    if (loading) return null;

    if (permissions && !canView) {
        return (
            <div className="flex flex-col items-center justify-center h-full w-full gap-y-5">
                <i className="dx-icon-eyeclose !text-[200px] !text-focus-500/20" />
                <p className="text-2xl font-bold text-main/60">
                    No tenés permiso para acceder a esta página
                </p>
            </div>
        );
    }

    return (
        <div className="flex flex-col w-full min-w-full h-full rounded-dx font-sans overflow-hidden">
            <div className="flex-1 min-h-0">
                <Splitter
                    orientation="horizontal"
                    width="100%"
                    height="100%"
                    className="gap-2"
                >
                    <SplitterItem
                        collapsed={false}
                        minSize="22%"
                        maxSize="40%"
                        size="28%"
                    >
                        <GeoTreeView
                            countries={countryNodes}
                            getChildren={getChildren}
                            selectedId={selectedNode?.id ?? null}
                            onSelect={setSelectedNode}
                            onExpand={handleExpand}
                            collapsedIds={collapsedIds}
                            setCollapsedIds={setCollapsedIds}
                            loadingIds={loadingIds}
                            ancestorIds={ancestorIds}
                        />
                    </SplitterItem>
                    <SplitterItem resizable maxSize="80%">
                        <div className="h-full w-full flex flex-col min-h-0 gap-1.5">
                            <div className="flex items-center justify-between shrink-0 px-0.5">
                                <div className="flex flex-col min-w-0">
                                    <span className="text-sm font-semibold text-main truncate">
                                        {gridTitle}
                                    </span>
                                    <span className="text-[11px] text-main/45">
                                        {gridData.length} {unitLabel}
                                    </span>
                                </div>
                            </div>
                            <div className="flex-1 min-h-0">
                                <GenericDataGrid
                                    recoveryVisibility={recoveryVisibility}
                                    ref={gridRef}
                                    gridId={`geography-${gridLevel}-grid`}
                                    keyExpr="id"
                                    dataSource={gridData}
                                    remoteOperations={false}
                                    columns={columns}
                                    actions={actions}
                                    columnDefaults={{
                                        allowFiltering: true,
                                        allowHeaderFiltering: true,
                                    }}
                                    allowColumnReordering
                                    allowColumnResizing
                                    showBorders
                                    rowAlternationEnabled
                                    hoverStateEnabled
                                    paging={{
                                        enabled: true,
                                        pageSize: 20,
                                        pageSizes: [10, 20, 50, 100],
                                    }}
                                    sorting={{ mode: "multiple" }}
                                    filterRow
                                    headerFilter
                                    filterPanel
                                    searchPanel={{
                                        visible: true,
                                        width: 280,
                                        placeholder: "Buscar...",
                                        highlightSearchText: true,
                                    }}
                                    selection={{ mode: "none" }}
                                    editing={{
                                        allowAdding:
                                            isRecoveryMode ? false : canModifyLevel,
                                        allowUpdating: false,
                                        allowDeleting: false,
                                        useIcons: true,
                                        onAdd: handleAdd,
                                    }}
                                    export={{
                                        enabled: true,
                                        fileName: "Geografia",
                                        formats: ["xlsx"],
                                    }}
                                    columnChooser
                                    stateStoring={stateStoring}
                                    onRowDblClick={handleRowDblClick}
                                />
                            </div>
                        </div>
                    </SplitterItem>
                </Splitter>
            </div>

            <CountryCreationModal
                isOpen={modalKind === "country"}
                onClose={() => setModalKind(null)}
                onHidden={() => setModalInitial(null)}
                onSuccess={handleModalSuccess}
                initialData={modalKind === "country" ? modalInitial : null}
            />
            <StateCreationModal
                isOpen={modalKind === "state"}
                onClose={() => setModalKind(null)}
                onHidden={() => setModalInitial(null)}
                onSuccess={handleModalSuccess}
                initialData={modalKind === "state" ? modalInitial : null}
                defaultCountryId={defaultCountryForState?.id ?? null}
                defaultCountryCode={defaultCountryForState?.code ?? null}
            />
            <CityCreationModal
                isOpen={modalKind === "city"}
                onClose={() => setModalKind(null)}
                onHidden={() => setModalInitial(null)}
                onSuccess={handleModalSuccess}
                initialData={modalKind === "city" ? modalInitial : null}
                defaultStateId={defaultStateIdForCity}
            />
        </div>
    );
};

export default GeographyClient;
