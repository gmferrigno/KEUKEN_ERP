'use client';

import { canDo } from "@repo/access";
import {
    confirmDelete,
    GenericDataGrid,
    IGenericDataGridColumn,
} from '@repo/devextreme';
import GenericEmpty from "@/components/GenericEmpty";
import { useAuth } from "@/contexts/AuthContext";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    IFPriceList,
    IFPriceListCatalogItem,
    IFPriceListItemCreate,
    IFReferencePeek,
} from "@repo/api-contracts/erp";
import { priceListsService } from "@repo/erp-services/priceLists/priceLists.service";
import { pricesService } from "@repo/erp-services/priceLists/prices.service";
import CustomStore from "devextreme/data/custom_store";
import notify from "devextreme/ui/notify";
import { formatPercent, formatPrice } from "@/app/lib/utils/prittier";
import AddNewRule from "./components/addNewRule";
import SaleTermsModal, { SaleTermsModalTarget } from "./components/saleTermsModal";
import TableHeader from "./components/TableHeader";
import { QueuedPriceListRule, useEditMode } from "../components/actions/editMode";
import { Template } from "devextreme-react/core/template";
import { useSearchParams } from 'next/navigation';
import { createGridStateStorage } from "@/lib/storage/gridStateStorage";
import { FIELD_LIMITS } from "@/app/lib/constants/common.constants";

const { customLoad, customSave } = createGridStateStorage({ gridId: 'pricelists-catalog-grid' });

const getUnsavedValue = (gridInstance: any, key: string, fieldName: string, fallbackValue: any) => {
    if (!gridInstance) return fallbackValue;
    const changes = gridInstance.option("editing.changes") || [];
    const change = changes.find((c: any) => c.key === key);
    if (change && change.data && change.data[fieldName] !== undefined) {
        return change.data[fieldName];
    }
    return fallbackValue;
};

interface PriceListDetailClientProps {
    initialId?: string;
}

const PriceListDetailClient = ({ initialId }: PriceListDetailClientProps) => {
    const { permissions, loading, token, currentCompany } = useAuth();
    const gridRef = useRef<any>(null);
    const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const knownTermsIdsRef = useRef<Record<string, string>>({});

    const [isEditingMode, setIsEditingMode] = useState(false);
    const [selectedPriceListId, setSelectedPriceListId] = useState<string | null>(null);
    const [selectedPriceList, setSelectedPriceList] = useState<IFPriceList | null>(null);
    const [referencePricelistId, setReferencePricelistId] = useState<string | null>(null);
    const [quoteQty, setQuoteQty] = useState<number | null>(null);
    const [searchQuery, setSearchQuery] = useState<string>("");
    const [pendingCreates, setPendingCreates] = useState<QueuedPriceListRule[]>([]);
    const [referencePeekMap, setReferencePeekMap] = useState<Record<string, IFReferencePeek>>({});

    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [saleTermsTarget, setSaleTermsTarget] = useState<SaleTermsModalTarget | null>(null);
    const [isSaleTermsOpen, setIsSaleTermsOpen] = useState(false);
    const [refreshVersion, setRefreshVersion] = useState(0);
    const [pageIndex, setPageIndex] = useState(0);
    const [pageSize, setPageSize] = useState(50);
    const [editedItemsPagesMap, setEditedItemsPagesMap] = useState<Record<string, number>>({});
    const [loadedLeafItems, setLoadedLeafItems] = useState<Array<{ itemId: string; price: number }>>([]);

    const [initialModalData, setInitialModalData] = useState<
        | {
              productId: string;
              productLabel?: string;
              productCode?: string;
              priceTarget: number;
              occupiedItemIds?: string[];
          }
        | undefined
    >(undefined);

    const modifiedPages = useMemo(() => {
        const uniquePageIndexes = Array.from(new Set(Object.values(editedItemsPagesMap)));
        return uniquePageIndexes.map(index => index + 1).sort((a, b) => a - b);
    }, [editedItemsPagesMap]);

    const searchParams = useSearchParams();
    const queryId = initialId || searchParams?.get('id') || null;

    const canView = useMemo(() => {
        return permissions ? canDo('view', ['commercialPriceLists'], permissions) : false;
    }, [permissions]);

    const canModify = useMemo(() => {
        return permissions ? canDo('modify', ['commercialPriceLists'], permissions) : false;
    }, [permissions]);

    const pricelistOperation = useMemo(
        () => (selectedPriceList?.pricelistType?.operation || null),
        [selectedPriceList]
    );
    const isSaleList = (pricelistOperation || "").toLowerCase() === "sale";

    const handleReloadCatalog = useCallback(async () => {
        setRefreshVersion(prev => prev + 1);
    }, []);

    /** Elimina regla específica de ítem (DELETE pricelist-items/{ruleId}) con confirmación. */
    const handleRemoveItemRule = useCallback(
        async (rowData: IFPriceListCatalogItem) => {
            if (!token) {
                notify('Error de autenticación', 'error', 3000);
                return;
            }
            if (!rowData?.id) {
                notify('No se pudo identificar la regla a eliminar', 'error', 3000);
                return;
            }

            const itemName =
                rowData.itemDisplayName ||
                rowData.itemName ||
                rowData.itemSku ||
                rowData.productDescription ||
                rowData.productCode;

            const confirmed = await confirmDelete({
                title: 'Eliminar regla de ítem',
                itemLabel: 'la regla específica de',
                itemName,
            });
            if (!confirmed) return;

            setIsLoading(true);
            try {
                const res = await priceListsService.removeRule(rowData.id, token);
                notify(
                    res.promotedToProduct
                        ? 'Regla eliminada; el precio quedó a nivel producto'
                        : 'Regla de ítem eliminada',
                    'success',
                    3000
                );
                await handleReloadCatalog();
            } catch (error: unknown) {
                console.error('Error removing item rule:', error);
                notify(
                    error instanceof Error && error.message
                        ? error.message
                        : 'Error al eliminar la regla',
                    'error',
                    3500
                );
            } finally {
                setIsLoading(false);
            }
        },
        [token, handleReloadCatalog]
    );

    const handleQueueRule = useCallback((rule: IFPriceListItemCreate, label: string) => {
        setPendingCreates(prev => [
            ...prev,
            {
                tempId: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                label,
                payload: rule,
            },
        ]);
    }, []);

    const handleClearPendingCreates = useCallback(() => {
        setPendingCreates([]);
    }, []);

    const queuedItemIds = useMemo(
        () =>
            pendingCreates
                .map((entry) => entry.payload.itemId)
                .filter((id): id is string => Boolean(id)),
        [pendingCreates]
    );

    useEffect(() => {
        if (!token || !selectedPriceListId || !isSaleList || !referencePricelistId || loadedLeafItems.length === 0) {
            setReferencePeekMap({});
            return;
        }
        let cancelled = false;
        Promise.all(
            loadedLeafItems.map(async (entry) => {
                try {
                    const peek = await pricesService.referencePeek(
                        selectedPriceListId,
                        {
                            itemId: entry.itemId,
                            referencePricelistId,
                            saleUnitPrice: entry.price,
                            qty: quoteQty ?? 1,
                        },
                        token,
                        currentCompany?.id
                    );
                    return [entry.itemId, peek] as const;
                } catch {
                    return null;
                }
            })
        ).then((entries) => {
            if (cancelled) return;
            const next: Record<string, IFReferencePeek> = {};
            for (const item of entries) {
                if (item) next[item[0]] = item[1];
            }
            setReferencePeekMap(next);
        });
        return () => {
            cancelled = true;
        };
    }, [token, selectedPriceListId, isSaleList, referencePricelistId, loadedLeafItems, quoteQty, currentCompany?.id]);

    const dataSource = useMemo(() => {
        if (!selectedPriceListId || !token) {
            return [];
        }

        return new CustomStore({
            key: 'itemId',
            load: async (loadOptions) => {
                try {
                    const skip = loadOptions.skip || 0;
                    const take = loadOptions.take || 50;

                    const res = await priceListsService.getFull(
                        selectedPriceListId,
                        token,
                        take,
                        skip,
                        {
                            q: searchQuery || null,
                            qty: quoteQty,
                        }
                    );

                    if (res.pricelist) {
                        setSelectedPriceList(res.pricelist);
                    }

                    const catalogItems = res.items || [];
                    setLoadedLeafItems(
                        catalogItems
                            .filter((it) => Boolean(it.itemId))
                            .map((it) => ({ itemId: it.itemId, price: it.price }))
                    );

                    const result: IFPriceListCatalogItem[] = [];
                    const productGroups: { [productId: string]: IFPriceListCatalogItem[] } = {};

                    catalogItems.forEach(item => {
                        if (!productGroups[item.productId]) {
                            productGroups[item.productId] = [];
                        }
                        productGroups[item.productId].push(item);
                    });

                    Object.keys(productGroups).forEach(productId => {
                        const group = productGroups[productId];
                        let generalItem = group.find(item => item.pricingScope === 'product');
                        if (!generalItem) {
                            generalItem = group[0];
                        }
                        if (!generalItem) return;

                        const parentRow: IFPriceListCatalogItem = {
                            ...generalItem,
                            id: generalItem.id,
                            itemId: productId,
                            productId: productId,
                            pricingScope: 'product',
                            state: 'General',
                            productDescription:
                                generalItem.productName ||
                                generalItem.productDescription,
                        };

                        result.push(parentRow);

                        const hasItemRule = group.some(item => item.pricingScope === 'item');
                        if (hasItemRule || isSaleList && referencePricelistId) {
                            group.forEach(child => {
                                if (child.itemId === productId) return;
                                if (child.state === 'Especifico' || (isSaleList && referencePricelistId)) {
                                    result.push({
                                        ...child,
                                        productDescription:
                                            child.itemDisplayName ||
                                            child.itemName ||
                                            child.productDescription,
                                    });
                                }
                            });
                        }
                    });

                    return {
                        data: result,
                        totalCount: res.metadata.total_items
                    };
                } catch (error: any) {
                    console.error("Error loading price list catalog:", error);
                    const errorMessage = error instanceof Error && error.message
                        ? error.message
                        : "Error al cargar los artículos de la lista de precios";
                    notify(errorMessage, "error", 3000);
                    return { data: [], totalCount: 0 };
                }
            }
        });
    }, [selectedPriceListId, token, refreshVersion, searchQuery, quoteQty, isSaleList, referencePricelistId]);

    const calculateCellValueWithInheritance = useCallback((fieldName: string) => {
        return (rowData: any) => {
            const grid = gridRef.current?.instance();
            if (!grid) return rowData[fieldName as keyof IFPriceListCatalogItem];

            const isChild = rowData.itemId !== rowData.productId;
            const currentState = getUnsavedValue(grid, rowData.itemId, 'state', rowData.state);

            if (isChild && currentState === 'General') {
                const visibleRows = grid.getVisibleRows();
                const parentRow = visibleRows.find((p: any) => p.data?.itemId === rowData.productId);
                const parent = parentRow?.data;
                if (parent) {
                    return getUnsavedValue(grid, parent.itemId, fieldName, parent[fieldName as keyof IFPriceListCatalogItem]);
                }
            }
            return getUnsavedValue(grid, rowData.itemId, fieldName, rowData[fieldName as keyof IFPriceListCatalogItem]);
        };
    }, []);

    const setCellValueWithState = useCallback((fieldName: string) => {
        return (newData: any, value: any, currentRowData: any) => {
            let val = value;
            if (fieldName === 'marginOverCostPct' && typeof val === 'number' && val > 100) {
                val = 100;
            }
            newData[fieldName] = val;
            if (currentRowData.itemId !== currentRowData.productId) {
                newData.state = 'Especifico';
            }
        };
    }, []);

    const dataGridProps = useMemo(() => ({
        onRowPrepared: (e: any) => {
            if (e.rowType === 'data' && (e.data?.itemId !== e.data?.productId)) {
                e.rowElement.classList.remove('dx-row-alt');
                e.rowElement.classList.add('!bg-focus-500/5', 'opacity-90');
            }
        },
        onCellPrepared: (e: any) => {
            if (
                e.rowType !== 'data' ||
                !e.cellElement ||
                e.column?.type === 'buttons' ||
                !e.column?.allowEditing
            ) {
                return;
            }
            // Modo edición: celdas editables con hint visual + cursor de celda.
            e.cellElement.classList.add(
                'pl-editable-cell',
                '!bg-focus-500/15',
                '!underline',
                '!decoration-dashed',
                '!decoration-focus-300/80',
                '!underline-offset-4',
                'hover:!bg-focus-500/25',
                'hover:!decoration-focus-300',
                'hover:!decoration-solid',
                'hover:!text-focus-300',
                'transition-colors',
                'duration-150',
                'cursor-pointer'
            );
            e.cellElement.style.cursor = 'pointer';
            e.cellElement.title = e.cellElement.title || 'Clic para editar';
        },
    }), []);

    useEffect(() => {
        // repaintChangesOnly del GenericDataGrid no re-pinta allowEditing al togglear modo.
        const grid = gridRef.current?.instance?.();
        if (!grid) return;
        requestAnimationFrame(() => {
            grid.repaint();
        });
    }, [isEditingMode]);

    const stateStoringOptions = useMemo(() => ({
        enabled: true,
        type: 'custom' as const,
        storageKey: 'pricelists-catalog-grid',
        savingTimeout: 1000,
        customLoad,
        customSave,
    }), []);

    const {
        editingOptions,
        handleRevertRow,
        handleSaving,
        handleOptionChanged,
        handleToolbarPreparing
    } = useEditMode({
        isEditingMode,
        setIsEditingMode,
        gridRef,
        gridDataSource: [],
        setPriceListItems: () => { },
        canModify,
        token: token || "",
        selectedPriceListId,
        pendingCreates,
        onClearPendingCreates: handleClearPendingCreates,
        onSaveSuccess: handleReloadCatalog,
        setIsLoading,
        modifiedPages,
        pageIndex,
        setPageIndex
    });

    const handleGridOptionChanged = useCallback((e: any) => {
        if (e.fullName === 'searchPanel.text') {
            const nextText = String(e.value ?? '').trim();
            if (searchDebounceRef.current) {
                clearTimeout(searchDebounceRef.current);
            }
            searchDebounceRef.current = setTimeout(() => {
                setSearchQuery((prev) => {
                    if (prev !== nextText) {
                        setPageIndex(0);
                    }
                    return nextText;
                });
            }, 350);
            return;
        }
        if (e.name === 'editing') {
            const currentChanges = e.component.option("editing.changes") || [];
            setEditedItemsPagesMap(prev => {
                const next = { ...prev };
                let mapChanged = false;

                currentChanges.forEach((change: any) => {
                    if (next[change.key] === undefined) {
                        next[change.key] = pageIndex;
                        mapChanged = true;
                    }
                });

                const activeKeys = new Set(currentChanges.map((c: any) => c.key));
                Object.keys(next).forEach(key => {
                    if (!activeKeys.has(key)) {
                        delete next[key];
                        mapChanged = true;
                    }
                });

                return mapChanged ? next : prev;
            });
        }
        handleOptionChanged(e);
    }, [handleOptionChanged, pageIndex]);

    useEffect(() => {
        const grid = gridRef.current?.instance();
        if (!grid) return;
        const pagerElement = grid.element().querySelector('.dx-pages');
        if (pagerElement) {
            const pages = pagerElement.querySelectorAll('.dx-page');
            pages.forEach((pageEl: any) => {
                const pageNum = parseInt(pageEl.textContent || "", 10);
                if (!isNaN(pageNum) && modifiedPages.includes(pageNum)) {
                    pageEl.classList.add('!text-focus-500', '!font-bold', 'underline', 'underline-offset-4');
                } else {
                    pageEl.classList.remove('!text-focus-500', '!font-bold', 'underline', 'underline-offset-4');
                }
            });
        }
    }, [modifiedPages, pageIndex]);

    useEffect(() => {
        if (!isEditingMode) {
            setEditedItemsPagesMap({});
        }
    }, [isEditingMode]);

    const openSaleTermsModal = useCallback((rowData: IFPriceListCatalogItem) => {
        if (!selectedPriceListId) return;
        const isProductRow = rowData.itemId === rowData.productId;
        const scopeKey = `${selectedPriceListId}:${rowData.productId}:${isProductRow ? 'product' : rowData.itemId}`;
        setSaleTermsTarget({
            pricelistId: selectedPriceListId,
            productId: rowData.productId,
            itemId: isProductRow ? null : rowData.itemId,
            label: rowData.productDescription || rowData.productCode || rowData.itemId,
            minSaleQty: rowData.minSaleQty ?? 1,
            saleMultiple: rowData.saleMultiple ?? 1,
            packagingLevelCode: rowData.saleTermsPackagingLevelCode || 'UNIDAD',
            currentScope: rowData.minSaleQtyScope || rowData.saleMultipleScope || 'list',
            knownTermsId: knownTermsIdsRef.current[scopeKey] || null,
        });
        setIsSaleTermsOpen(true);
    }, [selectedPriceListId]);

    const renderProductDescription = useCallback((cellData: any) => {
        const rowData = cellData.data || cellData.row?.data;
        if (!rowData) return null;
        const isChild = rowData.itemId !== rowData.productId;
        if (isChild) {
            return (
                <div className="flex items-center gap-x-2 pl-5 text-main/75">
                    <i className="text-focus-300 text-xs dx-icon dx-icon-return" style={{ transform: 'scaleX(-1)', display: 'inline-block' }}></i>
                    <span>{rowData.productDescription || rowData.productCode || rowData.itemId}</span>
                </div>
            );
        }
        return (
            <div className="flex items-center">
                <span className="font-semibold text-main">{rowData.productDescription || rowData.productCode || rowData.productId}</span>
            </div>
        );
    }, []);

    const renderState = useCallback((cellData: any) => {
        const rowData = cellData.data || cellData.row?.data;
        if (!rowData) return null;
        const grid = gridRef.current?.instance();
        const currentState = getUnsavedValue(grid, rowData.itemId, 'state', rowData.state);
        return (
            <div className="flex items-center justify-center w-full h-full">
                <span className={`inline-flex text-main items-center justify-center px-2 py-0.5 rounded-xs text-xs font-semibold ${currentState === 'Especifico'
                    ? 'bg-focus-300/60'
                    : 'bg-focus-500/40'
                    }`}>
                    {currentState === 'Especifico' ? 'Item' : 'Producto'}
                </span>
            </div>
        );
    }, [gridRef]);

    const renderSaleTerms = useCallback((cellData: any) => {
        const rowData: IFPriceListCatalogItem | undefined = cellData.data || cellData.row?.data;
        if (!rowData) return null;
        const minQ = rowData.minSaleQty ?? 1;
        const mult = rowData.saleMultiple ?? 1;
        const pkg = rowData.saleTermsPackagingLevelCode;
        const scope = rowData.minSaleQtyScope || rowData.saleMultipleScope || 'list';
        const isExplicit =
            (rowData.itemId === rowData.productId && scope === 'product') ||
            (rowData.itemId !== rowData.productId && scope === 'item');

        return (
            <button
                type="button"
                disabled={!canModify}
                onClick={(e) => {
                    e.stopPropagation();
                    if (canModify) openSaleTermsModal(rowData);
                }}
                onMouseDown={(e) => e.stopPropagation()}
                title={
                    canModify
                        ? "Editar cantidad mínima y múltiplo de venta"
                        : "Términos de venta"
                }
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs transition-colors ${
                    isExplicit
                        ? "bg-focus-300/25 text-main font-semibold border border-focus-300/40"
                        : "bg-main/5 text-main/70"
                } ${canModify ? "hover:bg-focus-500/20 cursor-pointer" : "cursor-default"}`}
            >
                <span>
                    Mín {minQ} · x{mult}
                    {pkg && pkg !== "UNIDAD" ? ` (${pkg})` : ""}
                </span>
            </button>
        );
    }, [canModify, openSaleTermsModal]);

    const renderActions = useCallback((cellData: any) => {
        const rowData = cellData.data || cellData.row?.data;
        if (!rowData) return null;
        if (isEditingMode) {
            const grid = gridRef.current?.instance();
            const changes = grid ? (grid.option("editing.changes") || []) : [];
            const hasChanges = changes.some((c: any) => c.key === rowData.itemId);
            const isDeleted = changes.some((c: any) => c.key === rowData.itemId && c.type === 'remove');
            const isItemRule = rowData.pricingScope === 'item' && rowData.itemId !== rowData.productId;

            return (
                <div className="flex items-center justify-center gap-x-1.5">
                    <button
                        disabled={!hasChanges}
                        onClick={(e) => {
                            e.stopPropagation();
                            handleRevertRow(rowData.itemId);
                        }}
                        onMouseDown={(e) => e.stopPropagation()}
                        className={`p-0.5 rounded-full flex items-center justify-center leading-none transition-colors ${hasChanges
                            ? 'hover:bg-main/10 text-main/60 hover:text-main cursor-pointer'
                            : 'text-main/20 cursor-not-allowed'
                            }`}
                        title={hasChanges ? "Deshacer cambios de esta fila" : "Sin cambios"}
                    >
                        <i className="dx-icon-revert text-sm" />
                    </button>

                    {isItemRule && (
                        <button
                            onClick={async (e) => {
                                e.stopPropagation();
                                if (isDeleted) return;
                                const itemName =
                                    rowData.itemDisplayName ||
                                    rowData.itemName ||
                                    rowData.itemSku ||
                                    rowData.productDescription ||
                                    rowData.productCode;
                                const confirmed = await confirmDelete({
                                    title: 'Eliminar regla de ítem',
                                    itemLabel: 'la regla específica de',
                                    itemName,
                                });
                                if (!confirmed) return;
                                const grid = gridRef.current?.instance();
                                if (grid) {
                                    const visibleRows = grid.getVisibleRows();
                                    const rowIndex = visibleRows.findIndex(
                                        (row: any) =>
                                            row.data?.itemId === rowData.itemId
                                    );
                                    if (rowIndex >= 0) {
                                        grid.deleteRow(rowIndex);
                                    }
                                }
                            }}
                            onMouseDown={(e) => e.stopPropagation()}
                            className={`p-0.5 rounded-full flex items-center justify-center leading-none transition-colors cursor-pointer ${isDeleted
                                ? 'bg-rose-500/10 text-rose-500'
                                : 'text-main/40 hover:bg-rose-500/10 hover:text-rose-500'}`}
                            title={isDeleted ? "Regla marcada para eliminar" : "Eliminar regla específica"}
                        >
                            <i className="dx-icon-trash text-sm" />
                        </button>
                    )}
                </div>
            );
        }

        if (!canModify) return null;
        const isProductRow = rowData.itemId === rowData.productId || rowData.pricingScope === 'product';
        const isItemRule =
            rowData.pricingScope === 'item' && rowData.itemId !== rowData.productId;

        return (
            <div className="flex items-center justify-center gap-1.5">
                {isProductRow && (
                    <button
                        onClick={(e) => {
                            e.stopPropagation();
                            const productId = rowData.productId as string;
                            const grid = gridRef.current?.instance?.();
                            const pageRows: any[] =
                                grid?.getDataSource?.()?.items?.() || [];
                            const occupiedItemIds = pageRows
                                .filter(
                                    (row) =>
                                        row?.productId === productId &&
                                        String(row?.pricingScope || '').toLowerCase() ===
                                            'item' &&
                                        row?.itemId &&
                                        row.itemId !== productId
                                )
                                .map((row) => String(row.itemId));
                            setInitialModalData({
                                productId,
                                productLabel:
                                    rowData.productDescription ||
                                    rowData.productCode ||
                                    productId,
                                productCode: rowData.productCode || undefined,
                                priceTarget: rowData.price || 0,
                                occupiedItemIds,
                            });
                            setIsModalOpen(true);
                        }}
                        onMouseDown={(e) => e.stopPropagation()}
                        className="p-0.5 rounded-full hover:bg-focus-500/10 text-focus-300 transition-colors cursor-pointer flex items-center justify-center leading-none"
                        title="Añadir regla específica de ítem"
                    >
                        <i className="dx-icon-add text-sm" />
                    </button>
                )}
                {isItemRule && (
                    <button
                        type="button"
                        disabled={isLoading}
                        onClick={(e) => {
                            e.stopPropagation();
                            void handleRemoveItemRule(rowData);
                        }}
                        onMouseDown={(e) => e.stopPropagation()}
                        className="p-0.5 rounded-full hover:bg-rose-500/10 text-main/40 hover:text-rose-500 transition-colors cursor-pointer flex items-center justify-center leading-none disabled:opacity-40 disabled:cursor-not-allowed"
                        title="Eliminar regla específica de ítem"
                    >
                        <i className="dx-icon-trash text-sm" />
                    </button>
                )}
                <button
                    onClick={(e) => {
                        e.stopPropagation();
                        openSaleTermsModal(rowData);
                    }}
                    onMouseDown={(e) => e.stopPropagation()}
                    className="p-0.5 rounded-full hover:bg-focus-500/10 text-focus-300 transition-colors cursor-pointer flex items-center justify-center leading-none"
                    title="Configurar cantidad mínima y múltiplo de venta"
                >
                    <i className="dx-icon-preferences text-sm" />
                </button>
            </div>
        );
    }, [
        isEditingMode,
        canModify,
        handleRevertRow,
        gridRef,
        openSaleTermsModal,
        handleRemoveItemRule,
        isLoading,
    ]);

    const mergedEditingOptions = useMemo(() => ({
        ...editingOptions,
        allowAdding: canModify,
        useIcons: true,
        onAdd: () => {
            setInitialModalData(undefined);
            setIsModalOpen(true);
        },
    }), [editingOptions, canModify]);

    const columns = useMemo<IGenericDataGridColumn[]>(() => {
        const showReferenceCols = isSaleList && Boolean(referencePricelistId);
        const baseColumns: IGenericDataGridColumn[] = [
            {
                dataField: 'productDescription',
                caption: 'Artículo',
                allowEditing: false,
                cellTemplate: 'productDescriptionTemplate',
                width: 200,
            },
            {
                dataField: 'productCode',
                caption: 'Código',
                allowEditing: false,
                visible: true,
                width: 120,
            },
            {
                dataField: 'state',
                caption: 'Alcance',
                alignment: 'center',
                allowEditing: false,
                cellTemplate: 'stateTemplate',
                width: 110,
            },
            {
                dataField: 'itemId',
                caption: 'ID Artículo',
                allowEditing: false,
                visible: false,
            },
            {
                dataField: 'productId',
                caption: 'ID Producto',
                allowEditing: false,
                visible: false,
            },
            {
                dataField: 'cost',
                caption: 'Costo',
                dataType: 'number',
                allowEditing: false,
                customizeText: (cellInfo) => formatPrice(cellInfo.value),
            },
            {
                dataField: 'taxFactor',
                caption: 'Factor Impuesto',
                dataType: 'number',
                allowEditing: false,
                customizeText: (cellInfo) => formatPercent(cellInfo.value * 100),
            },
            {
                dataField: 'price',
                caption: 'Precio',
                dataType: 'number',
                allowEditing: isEditingMode && canModify,
                calculateCellValue: calculateCellValueWithInheritance('price'),
                setCellValue: setCellValueWithState('price'),
                customizeText: (cellInfo) => formatPrice(cellInfo.value),
            },
            {
                dataField: 'priceWithTax',
                caption: 'Precio c/Impuesto',
                dataType: 'number',
                allowEditing: false,
                customizeText: (cellInfo) => formatPrice(cellInfo.value),
            },
        ];

        if (showReferenceCols) {
            baseColumns.push(
                {
                    dataField: 'referenceUnitPrice',
                    caption: 'PVP Sugerido',
                    dataType: 'number',
                    allowEditing: false,
                    calculateCellValue: (rowData: IFPriceListCatalogItem) => {
                        const peek = referencePeekMap[rowData.itemId];
                        return peek?.referenceUnitPrice ?? null;
                    },
                    customizeText: (cellInfo) =>
                        cellInfo.value !== null && cellInfo.value !== undefined
                            ? formatPrice(cellInfo.value)
                            : '—',
                },
                {
                    dataField: 'referenceDiffUnit',
                    caption: 'Dif. vs PVP',
                    dataType: 'number',
                    allowEditing: false,
                    calculateCellValue: (rowData: IFPriceListCatalogItem) => {
                        const peek = referencePeekMap[rowData.itemId];
                        if (!peek || peek.referenceUnitPrice === null) return null;
                        const grid = gridRef.current?.instance();
                        const currentPrice = Number(
                            getUnsavedValue(grid, rowData.itemId, 'price', rowData.price) ?? 0
                        );
                        return currentPrice - peek.referenceUnitPrice;
                    },
                    cellRender: (cellInfo: any) => {
                        const val = cellInfo.value;
                        if (val === null || val === undefined) {
                            return <span className="text-main/40">—</span>;
                        }
                        const cls =
                            val > 0
                                ? 'text-amber-500 font-semibold'
                                : val < 0
                                  ? 'text-emerald-500 font-semibold'
                                  : 'text-main/70';
                        return (
                            <span className={cls}>
                                {val > 0 ? '+' : ''}
                                {formatPrice(val)}
                            </span>
                        );
                    },
                }
            );
        }

        baseColumns.push(
            {
                dataField: 'marginOverCostPct',
                caption: 'Margen s/Costo',
                dataType: 'number',
                allowEditing: isEditingMode && canModify,
                calculateCellValue: calculateCellValueWithInheritance('marginOverCostPct'),
                setCellValue: setCellValueWithState('marginOverCostPct'),
                customizeText: (cellInfo) => formatPercent(cellInfo.value),
                validationRules: [
                    { type: 'range', max: FIELD_LIMITS.percentMax, message: FIELD_LIMITS.percentMaxMessage }
                ],
                editorOptions: {
                    max: FIELD_LIMITS.percentMax,
                }
            },
            {
                dataField: 'marginOverSalePct',
                caption: 'Margen s/Venta',
                dataType: 'number',
                allowEditing: false,
                customizeText: (cellInfo) => formatPercent(cellInfo.value),
            },
            {
                dataField: 'maxDiscountPct',
                caption: 'Descuento Máx.',
                dataType: 'number',
                allowEditing: isEditingMode && canModify,
                calculateCellValue: calculateCellValueWithInheritance('maxDiscountPct'),
                setCellValue: setCellValueWithState('maxDiscountPct'),
                customizeText: (cellInfo) => formatPercent(cellInfo.value),
            },
            {
                dataField: 'minSaleQty',
                caption: 'Mín. / Múltiplo',
                alignment: 'center',
                allowEditing: false,
                cellTemplate: 'saleTermsTemplate',
                width: 150,
            },
            ...(quoteQty !== null
                ? [
                      {
                          dataField: 'orderQuantity',
                          caption: 'Cant. Cotizada',
                          dataType: 'number' as const,
                          allowEditing: false,
                          width: 120,
                      },
                  ]
                : []),
            {
                type: 'buttons',
                caption: 'Acciones',
                alignment: 'center',
                allowEditing: false,
                width: 110,
                cellTemplate: 'actionsTemplate',
                buttons: [
                    {
                        name: 'customActions',
                        visible: true
                    }
                ]
            }
        );

        return baseColumns;
    }, [
        isSaleList,
        referencePricelistId,
        isEditingMode,
        canModify,
        calculateCellValueWithInheritance,
        setCellValueWithState,
        referencePeekMap,
        quoteQty,
    ]);

    const pagingOptions = useMemo(() => ({
        enabled: true,
        pageSize,
        pageSizes: [20, 50, 100],
        pageIndex,
        onPageIndexChange: setPageIndex,
        onPageSizeChange: (newPageSize: number) => {
            setPageSize(newPageSize);
            setEditedItemsPagesMap(prev => {
                const next: Record<string, number> = {};
                for (const key in prev) {
                    const oldPage = prev[key];
                    const estimatedIndex = oldPage * pageSize;
                    next[key] = Math.floor(estimatedIndex / newPageSize);
                }
                return next;
            });
        }
    }), [pageIndex, pageSize]);

    const searchPanelOptions = useMemo(() => ({
        visible: true,
        width: 350,
        placeholder: 'Buscar por SKU o nombre de producto...',
        highlightSearchText: true
    }), []);

    const exportOptions = useMemo(() => ({
        enabled: true,
        fileName: 'CatalogoListaDePrecios',
        allowExportSelectedData: true,
    }), []);

    const remoteOperationsOptions = useMemo(() => ({ paging: true, filtering: false, sorting: false }), []);

    if (loading || isLoading) {
        return (
            <div className="flex items-center justify-center h-full w-full gap-x-2">
                <i className="dx-icon-refresh animate-spin text-focus-500 text-3xl" />
                <span className="text-lg font-medium text-main/80">Cargando lista de precios...</span>
            </div>
        );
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
            <div className="w-full h-full flex flex-col gap-y-2">
                <TableHeader
                    selectedPriceListId={selectedPriceListId}
                    onPriceListChange={(id, pl) => {
                        setSelectedPriceListId(id);
                        setSelectedPriceList(pl ?? null);
                        setPageIndex(0);
                        setEditedItemsPagesMap({});
                        setPendingCreates([]);
                    }}
                    referencePricelistId={referencePricelistId}
                    onReferencePricelistChange={setReferencePricelistId}
                    quoteQty={quoteQty}
                    onQuoteQtyChange={(qty) => {
                        setQuoteQty(qty);
                        setPageIndex(0);
                    }}
                    disabled={isEditingMode}
                    token={token}
                    companyId={currentCompany?.id}
                    queryId={queryId}
                    onResetSelection={() => {
                        setPageIndex(0);
                        setEditedItemsPagesMap({});
                        setPendingCreates([]);
                    }}
                />

                {pendingCreates.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 px-3 py-2 rounded-dx bg-focus-500/10 border border-focus-500/30 text-xs">
                        <span className="font-semibold text-focus-300">
                            Altas en lote pendientes ({pendingCreates.length}):
                        </span>
                        {pendingCreates.map((entry) => (
                            <span
                                key={entry.tempId}
                                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-main/10 text-main"
                            >
                                <span>{entry.label}</span>
                                <button
                                    type="button"
                                    onClick={() =>
                                        setPendingCreates((prev) =>
                                            prev.filter((x) => x.tempId !== entry.tempId)
                                        )
                                    }
                                    className="text-main/60 hover:text-rose-500 cursor-pointer"
                                    title="Quitar del lote"
                                >
                                    <i className="dx-icon-close text-[10px]" />
                                </button>
                            </span>
                        ))}
                    </div>
                )}

                <div className="w-full flex-1 min-h-0 flex flex-col">
                    {selectedPriceListId ? (
                        <GenericDataGrid
                            ref={gridRef}
                            dataSource={dataSource}
                            gridId="pricelists-catalog-grid"
                            keyExpr="itemId"
                            remoteOperations={remoteOperationsOptions}
                            columns={columns}
                            allowColumnReordering={true}
                            allowColumnResizing={true}
                            showBorders={true}
                            rowAlternationEnabled={true}
                            hoverStateEnabled={true}
                            paging={pagingOptions}
                            filterRow={true}
                            headerFilter={true}
                            searchPanel={searchPanelOptions}
                            export={exportOptions}
                            editing={mergedEditingOptions}
                            onSaving={handleSaving}
                            onToolbarPreparing={handleToolbarPreparing}
                            onOptionChanged={handleGridOptionChanged}
                            dataGridProps={dataGridProps}
                            stateStoring={stateStoringOptions}
                            className="[&_.dx-datagrid-rowsview_td]:!align-middle [&_.dx-cell-modified]:!bg-focus-500/10 [&_.dx-cell-modified]:!text-focus-300 [&_.dx-cell-modified::after]:!border-focus-300 [&_.dx-row-removed_>_td]:!bg-rose-500/10"
                        >
                            <Template name="productDescriptionTemplate" render={renderProductDescription} />
                            <Template name="stateTemplate" render={renderState} />
                            <Template name="saleTermsTemplate" render={renderSaleTerms} />
                            <Template name="actionsTemplate" render={renderActions} />
                        </GenericDataGrid>
                    ) : (
                        <GenericEmpty
                            title="Ninguna lista de precios seleccionada"
                            description="Utiliza el desplegable de arriba para cargar los productos, precios y reglas de la lista."
                        />
                    )}
                </div>
            </div>

            {selectedPriceListId && (
                <AddNewRule
                    isOpen={isModalOpen}
                    onClose={() => setIsModalOpen(false)}
                    onHidden={() => setInitialModalData(undefined)}
                    onSuccess={() => {
                        setRefreshVersion((v) => v + 1);
                    }}
                    pricelistId={selectedPriceListId}
                    pricelistOperation={pricelistOperation}
                    referencePricelistId={referencePricelistId}
                    queueInBulk={isEditingMode}
                    onQueueRule={handleQueueRule}
                    queuedItemIds={queuedItemIds}
                    initialData={initialModalData}
                />
            )}

            <SaleTermsModal
                isOpen={isSaleTermsOpen}
                target={saleTermsTarget}
                onClose={() => setIsSaleTermsOpen(false)}
                onHidden={() => setSaleTermsTarget(null)}
                onSuccess={(savedTermsId) => {
                    if (saleTermsTarget) {
                        const scopeKey = `${saleTermsTarget.pricelistId}:${saleTermsTarget.productId}:${saleTermsTarget.itemId || 'product'}`;
                        if (savedTermsId) {
                            knownTermsIdsRef.current[scopeKey] = savedTermsId;
                        } else {
                            delete knownTermsIdsRef.current[scopeKey];
                        }
                    }
                    setRefreshVersion((v) => v + 1);
                }}
            />
        </div>
    );
};

export default PriceListDetailClient;
