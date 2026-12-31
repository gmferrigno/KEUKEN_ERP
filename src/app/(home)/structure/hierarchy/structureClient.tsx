"use client";

import { useRecovery, RECOVERY_ENTITIES } from "@repo/recovery";
import PERMISSIONS_CONSTANTS from "@repo/access";
import { canDo, useGridColumns, type IAccessGridColumn } from "@repo/access";
import { commonService } from "@repo/erp-services/common.service";
import { establishmentsService } from "@repo/erp-services/userContext/establishments.service";
import { logisticsCentersService } from "@repo/erp-services/userContext/logisticsCenters.service";
import { branchesService } from "@repo/erp-services/userContext/branches.service";
import {
    IFBranch,
    IFEstablishment,
    IFLogisticsCenter,
} from "@repo/api-contracts/erp";
import {
    confirmDelete,
    escapeHtmlValue,
    GenericDataGrid,
    IGenericDataGridColumn,
} from "@repo/devextreme";
import { useAuth } from "@/contexts/AuthContext";
import { createGridStateStorage } from "@/lib/storage/gridStateStorage";
import Splitter, { Item as SplitterItem } from "devextreme-react/splitter";
import { CheckBox } from "devextreme-react/check-box";
import notify from "devextreme/ui/notify";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import EstablishmentCreationModal from "../establishments/components/actions/establishmentCreation";
import LogisticCenterCreationModal from "../logisticCenters/components/actions/logisticCenterCreation";
import BranchCreationModal from "../branches/components/actions/branchCreation";
import StructureTreeView from "./treeView";
import {
    StructureGridLevel,
    StructureNode,
    gridLevelFromNode,
    kindLabel,
    kindTitle,
    toBranchNode,
    toCompanyNode,
    toPostNode,
} from "./types";

const { customLoad: companiesLoad, customSave: companiesSave } =
    createGridStateStorage({ gridId: "structure-companies-grid" });
const { customLoad: branchesLoad, customSave: branchesSave } =
    createGridStateStorage({ gridId: "structure-branches-grid" });
const { customLoad: postsLoad, customSave: postsSave } = createGridStateStorage({
    gridId: "structure-posts-grid",
});

type ModalKind = StructureGridLevel | null;

const sortByCodeName = <T extends { code?: string | null; name?: string | null }>(
    a: T,
    b: T
) =>
    (a.code || a.name || "").localeCompare(b.code || b.name || "", "es", {
        sensitivity: "base",
    });

const StructureClient = () => {
    const { token, permissions, loading, includeInactive, currentCompany, isSuperAdmin } =
        useAuth();
    const { isRecoveryMode, canRestore, recoveryVisibility } = useRecovery();
    const gridRef = useRef<any>(null);

    const [companies, setCompanies] = useState<IFEstablishment[]>([]);
    const [posts, setPosts] = useState<IFLogisticsCenter[]>([]);
    const [branches, setBranches] = useState<IFBranch[]>([]);
    const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
    const [selectedNode, setSelectedNode] = useState<StructureNode | null>(null);
    const [refreshVersion, setRefreshVersion] = useState(0);

    const [modalKind, setModalKind] = useState<ModalKind>(null);
    const [modalInitial, setModalInitial] = useState<any>(null);

    const canView = useMemo(() => {
        if (isSuperAdmin) return true;
        return permissions
            ? canDo(
                  "view",
                  ["establishments", "logisticsCenters", "branches"],
                  permissions
              )
            : false;
    }, [permissions, isSuperAdmin]);

    const canModifyCompanies = useMemo(() => {
        if (isSuperAdmin) return true;
        return permissions
            ? canDo("modify", PERMISSIONS_CONSTANTS.modifyEstablishments, permissions)
            : false;
    }, [permissions, isSuperAdmin]);

    const canModifyBranches = useMemo(() => {
        if (isSuperAdmin) return true;
        return permissions
            ? canDo("modify", PERMISSIONS_CONSTANTS.modifyBranches, permissions)
            : false;
    }, [permissions, isSuperAdmin]);

    const canModifyPosts = useMemo(() => {
        if (isSuperAdmin) return true;
        return permissions
            ? canDo(
                  "modify",
                  PERMISSIONS_CONSTANTS.modifyLogisticsCenters,
                  permissions
              )
            : false;
    }, [permissions, isSuperAdmin]);

    const gridLevel = useMemo(
        () => gridLevelFromNode(selectedNode),
        [selectedNode]
    );

    const canModifyLevel =
        gridLevel === "company"
            ? canModifyCompanies
            : gridLevel === "branch"
              ? canModifyBranches
              : canModifyPosts;

    const refreshAll = useCallback(() => {
        setRefreshVersion((v) => v + 1);
    }, []);

    useEffect(() => {
        if (!token || !currentCompany?.id) return;
        let cancelled = false;

        (async () => {
            try {
                const [estRes, lcRes, branchRes] = await Promise.all([
                    establishmentsService.getAll(
                        {
                            company_id: currentCompany.id,
                            include_inactive: includeInactive,
                            limit: 500,
                        },
                        token
                    ),
                    logisticsCentersService.getAll(
                        {
                            company_id: currentCompany.id,
                            include_inactive: includeInactive,
                            limit: 500,
                        },
                        token
                    ),
                    branchesService.getAll(
                        {
                            company_id: currentCompany.id,
                            include_inactive: includeInactive,
                            limit: 500,
                        },
                        token
                    ),
                ]);
                if (cancelled) return;
                setCompanies(estRes.items);
                setPosts(lcRes.items);
                setBranches(branchRes.items);
                setSelectedNode((prev) => {
                    if (!prev) return null;
                    if (prev.kind === "company") {
                        const found = estRes.items.find((e) => e.id === prev.id);
                        return found ? toCompanyNode(found) : null;
                    }
                    if (prev.kind === "branch") {
                        const found = branchRes.items.find((b) => b.id === prev.id);
                        return found ? toBranchNode(found) : null;
                    }
                    const found = lcRes.items.find((c) => c.id === prev.id);
                    return found ? toPostNode(found, prev.branchId) : null;
                });
            } catch (error: any) {
                notify(
                    error?.message || "Error al cargar la estructura organizacional",
                    "error",
                    3000
                );
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [
        token,
        currentCompany?.id,
        includeInactive,
        isRecoveryMode,
        recoveryVisibility,
        refreshVersion,
    ]);

    const companyNodes = useMemo(
        () => [...companies].sort(sortByCodeName).map(toCompanyNode),
        [companies]
    );

    const getChildren = useCallback(
        (node: StructureNode): StructureNode[] => {
            if (node.kind === "company") {
                return branches
                    .filter((b) => b.establishmentId === node.id)
                    .sort(sortByCodeName)
                    .map(toBranchNode);
            }
            if (node.kind === "branch") {
                if (!node.logisticsCenterId) return [];
                const post = posts.find((p) => p.id === node.logisticsCenterId);
                return post ? [toPostNode(post, node.id)] : [];
            }
            return [];
        },
        [branches, posts]
    );

    const ancestorIds = useMemo(() => {
        if (!selectedNode) return [];
        if (selectedNode.kind === "company") return [];
        if (selectedNode.kind === "branch") {
            return selectedNode.companyId ? [selectedNode.companyId] : [];
        }
        const branch = selectedNode.branchId
            ? branches.find((b) => b.id === selectedNode.branchId)
            : branches.find((b) => b.logisticsCenterId === selectedNode.id);
        if (!branch) return [];
        return [branch.establishmentId, branch.id].filter(Boolean) as string[];
    }, [selectedNode, branches]);

    const gridData = useMemo(() => {
        if (!selectedNode) return companies;
        if (selectedNode.kind === "company") {
            return branches.filter((b) => b.establishmentId === selectedNode.id);
        }
        if (selectedNode.kind === "branch") {
            return posts;
        }
        return posts;
    }, [selectedNode, companies, branches, posts]);

    const gridTitle = useMemo(() => {
        if (!selectedNode) return kindTitle("company");
        if (selectedNode.kind === "company") {
            return `Sucursales de ${selectedNode.name}`;
        }
        if (selectedNode.kind === "branch") {
            return `Puestos (${selectedNode.name})`;
        }
        return kindTitle("post");
    }, [selectedNode]);

    const unitLabel = kindLabel(gridLevel, gridData.length !== 1);

    const handleDelete = useCallback(
        async (data: any) => {
            const confirmed = await confirmDelete({
                title:
                    gridLevel === "company"
                        ? "Eliminar empresa"
                        : gridLevel === "branch"
                          ? "Eliminar sucursal"
                          : "Eliminar puesto",
                itemLabel:
                    gridLevel === "company"
                        ? "la empresa"
                        : gridLevel === "branch"
                          ? "la sucursal"
                          : "el puesto",
                itemName: data?.name || data?.code,
            });
            if (!confirmed) return;

            try {
                if (gridLevel === "company") {
                    await establishmentsService.delete(data.id, token);
                    notify("Empresa eliminada", "success", 2500);
                    setSelectedNode((prev) =>
                        prev?.id === data.id ? null : prev
                    );
                } else if (gridLevel === "branch") {
                    await branchesService.delete(data.id, token);
                    notify("Sucursal eliminada", "success", 2500);
                    setSelectedNode((prev) => {
                        if (!prev || prev.id !== data.id || prev.kind !== "branch") {
                            return prev;
                        }
                        const company = companies.find(
                            (e) => e.id === prev.companyId
                        );
                        return company ? toCompanyNode(company) : null;
                    });
                } else {
                    await logisticsCentersService.delete(data.id, token);
                    notify("Puesto eliminado", "success", 2500);
                    setSelectedNode((prev) => {
                        if (!prev || prev.id !== data.id || prev.kind !== "post") {
                            return prev;
                        }
                        const branch = prev.branchId
                            ? branches.find((b) => b.id === prev.branchId)
                            : null;
                        return branch ? toBranchNode(branch) : null;
                    });
                }
                refreshAll();
            } catch (error: any) {
                notify(error?.message || "No se pudo eliminar", "error", 3000);
            }
        },
        [branches, companies, gridLevel, refreshAll, token]
    );

    const handleRestore = useCallback(
        async (data: any) => {
            try {
                const entity =
                    gridLevel === "company"
                        ? RECOVERY_ENTITIES.ESTABLISHMENTS
                        : gridLevel === "branch"
                          ? RECOVERY_ENTITIES.BRANCHES
                          : RECOVERY_ENTITIES.LOGISTICS_CENTERS;
                await commonService.restore(
                    entity.schema,
                    entity.table,
                    data.id,
                    token
                );
                notify("Registro restaurado", "success", 2500);
                refreshAll();
            } catch (error: any) {
                notify(error?.message || "No se pudo restaurar", "error", 3000);
            }
        },
        [gridLevel, refreshAll, token]
    );

    const actions = useMemo(
        () => [
            {
                icon: "edit",
                hint: "Editar",
                onClick: async (data: any) => {
                    try {
                        if (gridLevel === "company") {
                            setModalInitial(
                                await establishmentsService.getById(data.id, token)
                            );
                        } else if (gridLevel === "branch") {
                            setModalInitial(
                                await branchesService.getById(data.id, token)
                            );
                        } else {
                            setModalInitial(
                                await logisticsCentersService.getById(data.id, token)
                            );
                        }
                    } catch {
                        setModalInitial(data);
                    }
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
            token,
        ]
    );

    const activeCol: IGenericDataGridColumn = useMemo(
        () => ({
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
        }),
        [includeInactive]
    );

    const recoveryCols: IGenericDataGridColumn[] = useMemo(
        () =>
            isRecoveryMode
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
                : [],
        [isRecoveryMode]
    );

    const companyColumns: IGenericDataGridColumn[] = useMemo(
        () => [
            { dataField: "id", caption: "ID", visible: false },
            { dataField: "code", caption: "Código", width: 120 },
            { dataField: "name", caption: "Nombre" },
            activeCol,
            ...recoveryCols,
        ],
        [activeCol, recoveryCols]
    );

    const postColumns: IGenericDataGridColumn[] = useMemo(
        () => [
            { dataField: "id", caption: "ID", visible: false },
            { dataField: "code", caption: "Código", width: 120 },
            { dataField: "name", caption: "Nombre" },
            activeCol,
            ...recoveryCols,
        ],
        [activeCol, recoveryCols]
    );

    const branchBaseColumns: IAccessGridColumn[] = useMemo(() => {
        const cols: IAccessGridColumn[] = [
            { dataField: "id", caption: "ID", visible: false },
            { dataField: "code", caption: "Código", width: 120 },
            { dataField: "name", caption: "Nombre" },
            {
                dataField: "logisticsCenterName",
                caption: "Puesto",
                cellTemplate: (container: HTMLElement, options: any) => {
                    const row = options.data;
                    if (!row?.logisticsCenterName && !row?.logisticsCenterCode) {
                        container.innerHTML =
                            '<span class="text-main/40">-</span>';
                        return;
                    }
                    const codeTag = row.logisticsCenterCode
                        ? `<span class="text-xs text-main/50 font-mono">(${escapeHtmlValue(row.logisticsCenterCode)})</span>`
                        : "";
                    container.innerHTML = `<span>${escapeHtmlValue(row.logisticsCenterName)} ${codeTag}</span>`;
                },
            },
            {
                dataField: "cashRegisterName",
                caption: "Caja Registradora",
                capability: "treasury.cashRegisters.lookup",
            },
            activeCol,
            ...recoveryCols,
        ];
        return cols;
    }, [activeCol, recoveryCols]);

    const branchColumns = useGridColumns(branchBaseColumns);

    const columns =
        gridLevel === "company"
            ? companyColumns
            : gridLevel === "branch"
              ? branchColumns
              : postColumns;

    const handleRowDblClick = useCallback(
        (e: any) => {
            const row = e?.data;
            if (!row?.id) return;
            if (gridLevel === "company") {
                const node = toCompanyNode(row as IFEstablishment);
                setSelectedNode(node);
                setCollapsedIds((prev) => ({ ...prev, [node.id]: false }));
            } else if (gridLevel === "branch") {
                const node = toBranchNode(row as IFBranch);
                setSelectedNode(node);
                setCollapsedIds((prev) => {
                    const next = { ...prev, [node.id]: false };
                    if (node.kind === "branch" && node.companyId) {
                        next[node.companyId] = false;
                    }
                    return next;
                });
            }
        },
        [gridLevel]
    );

    const handleAdd = useCallback(() => {
        setModalInitial(null);
        setModalKind(gridLevel);
    }, [gridLevel]);

    const handleModalSuccess = useCallback(() => {
        refreshAll();
    }, [refreshAll]);

    const defaultEstablishmentId =
        selectedNode?.kind === "company"
            ? selectedNode.id
            : selectedNode?.kind === "branch"
              ? selectedNode.companyId
              : null;

    const defaultLogisticsCenterId =
        selectedNode?.kind === "branch"
            ? selectedNode.logisticsCenterId
            : selectedNode?.kind === "post"
              ? selectedNode.id
              : null;

    const stateStoring =
        gridLevel === "company"
            ? {
                  enabled: true,
                  type: "custom" as const,
                  storageKey: "structure-companies-grid",
                  customLoad: companiesLoad,
                  customSave: companiesSave,
              }
            : gridLevel === "branch"
              ? {
                    enabled: true,
                    type: "custom" as const,
                    storageKey: "structure-branches-grid",
                    customLoad: branchesLoad,
                    customSave: branchesSave,
                }
              : {
                    enabled: true,
                    type: "custom" as const,
                    storageKey: "structure-posts-grid",
                    customLoad: postsLoad,
                    customSave: postsSave,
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
                        <StructureTreeView
                            companies={companyNodes}
                            getChildren={getChildren}
                            selectedId={selectedNode?.id ?? null}
                            onSelect={setSelectedNode}
                            collapsedIds={collapsedIds}
                            setCollapsedIds={setCollapsedIds}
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
                                    gridId={`structure-${gridLevel}-grid`}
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
                                        fileName: "Estructura",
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

            <EstablishmentCreationModal
                isOpen={modalKind === "company"}
                onClose={() => setModalKind(null)}
                onHidden={() => setModalInitial(null)}
                onSuccess={handleModalSuccess}
                initialData={modalKind === "company" ? modalInitial : null}
            />
            <BranchCreationModal
                isOpen={modalKind === "branch"}
                onClose={() => setModalKind(null)}
                onHidden={() => setModalInitial(null)}
                onSuccess={handleModalSuccess}
                initialData={modalKind === "branch" ? modalInitial : null}
                defaultEstablishmentId={defaultEstablishmentId}
                defaultLogisticsCenterId={defaultLogisticsCenterId}
            />
            <LogisticCenterCreationModal
                isOpen={modalKind === "post"}
                onClose={() => setModalKind(null)}
                onHidden={() => setModalInitial(null)}
                onSuccess={handleModalSuccess}
                initialData={modalKind === "post" ? modalInitial : null}
            />
        </div>
    );
};

export default StructureClient;
