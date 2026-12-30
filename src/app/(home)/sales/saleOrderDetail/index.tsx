'use client';

import { canDo } from "@repo/access";
import { GenericTabs, type ITabItem } from "@repo/custom-components";
import { Button, confirmDialog, GenericDataGrid, IGenericDataGridColumn } from '@repo/devextreme';
import GenericEmpty from "@/components/GenericEmpty";
import SectionHeader from "@/app/(home)/components/section/sectionHeader";
import { useAuth } from "@/contexts/AuthContext";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    IFOptionItem,
    IFSaleOrder,
    IFSaleOrderDetail,
    IFSaleOrderLifecycle,
    IFSaleOrderLine,
    IFSaleOrderPricingContext,
} from "@repo/api-contracts/erp";
import { saleOrdersService } from "@repo/erp-services/priceLists/saleOrders.service";
import { priceListsService } from "@repo/erp-services/priceLists/priceLists.service";
import notify from "devextreme/ui/notify";
import { useSearchParams } from 'next/navigation';
import { formatPrice } from "@/app/lib/utils/prittier";
import { SaleOrderDetailHeader } from "./components/SaleOrderDetailHeader";
import SaleOrderLinePricingModal from "./components/SaleOrderLinePricingModal";
import AdviseFacturasPanel from "./components/AdviseFacturasPanel";
import ConfirmSaleOrderModal from "./components/ConfirmSaleOrderModal";
import GeneratePrepModal from "./components/GeneratePrepModal";
import SaleOrderBackordersPanel from "./components/SaleOrderBackordersPanel";
import BackorderFormModal from "./components/BackorderFormModal";
import SaleOrderDetailSearch from "./components/SaleOrderDetailSearch";
import { getSaleOrderCodeMessage, parseSaleOrderError } from "@repo/erp-services/errors/saleOrders.errors";

const EDITABLE_STATES = new Set(["draft", "sent"]);
const CANCELLABLE_STATES = new Set(["draft", "sent", "sale"]);

const SaleOrderDetailClient = () => {
    const { token, currentCompany, permissions, isSuperAdmin, loading: authLoading } = useAuth();
    const searchParams = useSearchParams();
    const id = searchParams.get('id');
    const gridRef = useRef<any>(null);

    const [saleOrders, setSaleOrders] = useState<IFSaleOrder[]>([]);
    const [saleOrderDetail, setSaleOrderDetail] = useState<IFSaleOrderDetail | null>(null);
    const [pricingContext, setPricingContext] = useState<IFSaleOrderPricingContext | null>(null);
    const [referenceOptions, setReferenceOptions] = useState<IFOptionItem[]>([]);
    const [pricelistNameMap, setPricelistNameMap] = useState<Record<string, string>>({});
    const [isDetailLoading, setIsDetailLoading] = useState(false);
    const [detailLoadError, setDetailLoadError] = useState(false);
    const [savingHeader, setSavingHeader] = useState(false);
    const searchScope = `${currentCompany?.id ?? ""}:${Boolean(token)}`;

    const [isLineModalOpen, setIsLineModalOpen] = useState(false);
    const [selectedLine, setSelectedLine] = useState<IFSaleOrderLine | null>(null);
    const [isBackorderModalOpen, setIsBackorderModalOpen] = useState(false);
    const [backorderLineId, setBackorderLineId] = useState<string | null>(null);
    const [backordersReloadToken, setBackordersReloadToken] = useState(0);

    const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
    const [isGeneratePrepOpen, setIsGeneratePrepOpen] = useState(false);
    const [cancelling, setCancelling] = useState(false);
    const [prepNotice, setPrepNotice] = useState<{ orderId: string; reason: string } | null>(null);

    const canModify = useMemo(() => {
        if (isSuperAdmin) return true;
        return permissions ? canDo("modify", ["commercialPriceLists"], permissions) : false;
    }, [permissions, isSuperAdmin]);

    useEffect(() => {
        if (!token || !currentCompany?.id) return;
        let cancelled = false;

        Promise.all([
            saleOrdersService.getAll(token, 500, 0, { companyId: currentCompany.id }),
            priceListsService.getOptions(
                { companyId: currentCompany.id, state: "active", limit: 200 },
                token
            ),
            priceListsService.getOptions(
                {
                    companyId: currentCompany.id,
                    operation: "reference",
                    state: "active",
                    limit: 100,
                },
                token
            ),
        ])
            .then(([ordersRes, allListsRes, refListsRes]) => {
                if (cancelled) return;
                setSaleOrders(ordersRes.items);
                const map: Record<string, string> = {};
                for (const opt of allListsRes.items || []) {
                    map[opt.id] = opt.label;
                }
                setPricelistNameMap(map);
                setReferenceOptions(refListsRes.items || []);
            })
            .catch((error) => {
                console.error("Error al cargar datos auxiliares de pedidos:", error);
            });

        return () => {
            cancelled = true;
        };
    }, [token, currentCompany?.id]);

    const loadOrderAndContext = useCallback(
        async (orderId: string, showSpinner: boolean = true) => {
            if (!token) return;
            try {
                if (showSpinner) setIsDetailLoading(true);
                setDetailLoadError(false);
                const [detail, ctx] = await Promise.all([
                    saleOrdersService.getFullById(orderId, token, currentCompany?.id),
                    saleOrdersService
                        .getPricingContext(orderId, token, currentCompany?.id)
                        .catch(() => null),
                ]);
                setSaleOrderDetail(detail);
                setPricingContext(ctx);
            } catch (error) {
                const message = parseSaleOrderError(
                    error,
                    "Error al cargar el detalle del pedido"
                ).message;
                notify(message, "error", 4000);
                setSaleOrderDetail(null);
                setPricingContext(null);
                setDetailLoadError(true);
            } finally {
                if (showSpinner) setIsDetailLoading(false);
            }
        },
        [token, currentCompany?.id]
    );

    useEffect(() => {
        if (!id || !token) {
            setSaleOrderDetail(null);
            setPricingContext(null);
            setIsDetailLoading(false);
            setDetailLoadError(false);
            return;
        }
        void loadOrderAndContext(id, true);
    }, [id, token, loadOrderAndContext]);

    const visibleDetail = saleOrderDetail?.id === id ? saleOrderDetail : null;
    const selectedLabel =
        visibleDetail?.name ||
        saleOrders.find((o) => o.id === id)?.name ||
        null;

    const isOrderEditable = Boolean(
        visibleDetail && EDITABLE_STATES.has((visibleDetail.state || "").toLowerCase())
    );
    const canEditPricing = canModify && isOrderEditable;
    const canGeneratePrep =
        canModify && Boolean(visibleDetail && (visibleDetail.state || "").toLowerCase() === "sale");
    const canCancel =
        canModify &&
        Boolean(visibleDetail && CANCELLABLE_STATES.has((visibleDetail.state || "").toLowerCase()));

    const showInitialLoader = Boolean(id && !visibleDetail && (authLoading || isDetailLoading || !token));
    const headerTitle = visibleDetail?.name
        ? `Detalle del Pedido: ${visibleDetail.name}`
        : showInitialLoader
          ? "Detalle del Pedido: Cargando..."
          : "Detalle del Pedido de Venta";

    const handleChangeHeaderPricelist = useCallback(
        async (pricelistId: string) => {
            if (!saleOrderDetail || !token) return;
            setSavingHeader(true);
            try {
                await saleOrdersService.updateHeader(
                    saleOrderDetail.id,
                    { pricelistId },
                    token,
                    currentCompany?.id
                );
                notify("Lista de precios del pedido actualizada", "success", 2500);
                await loadOrderAndContext(saleOrderDetail.id, false);
            } catch (error: any) {
                notify(
                    error instanceof Error && error.message
                        ? error.message
                        : "No se pudo cambiar la lista del pedido",
                    "error",
                    3500
                );
            } finally {
                setSavingHeader(false);
            }
        },
        [currentCompany?.id, loadOrderAndContext, saleOrderDetail, token]
    );

    const handleChangeHeaderReference = useCallback(
        async (nextRefId: string | null) => {
            if (!saleOrderDetail || !token) return;
            setSavingHeader(true);
            try {
                await saleOrdersService.updateHeader(
                    saleOrderDetail.id,
                    nextRefId
                        ? { referencePricelistId: nextRefId }
                        : { clearReferencePricelist: true },
                    token,
                    currentCompany?.id
                );
                notify("Lista de referencia actualizada", "success", 2500);
                await loadOrderAndContext(saleOrderDetail.id, false);
            } catch (error: any) {
                notify(
                    error instanceof Error && error.message
                        ? error.message
                        : "No se pudo actualizar la lista de referencia",
                    "error",
                    3500
                );
            } finally {
                setSavingHeader(false);
            }
        },
        [currentCompany?.id, loadOrderAndContext, saleOrderDetail, token]
    );

    const handleDeleteLine = useCallback(
        async (line: IFSaleOrderLine) => {
            if (!saleOrderDetail || !token) return;
            try {
                await saleOrdersService.deleteLine(
                    saleOrderDetail.id,
                    line.id,
                    token,
                    currentCompany?.id
                );
                notify("Línea eliminada", "success", 2500);
                await loadOrderAndContext(saleOrderDetail.id, false);
            } catch (error: any) {
                notify(
                    error instanceof Error && error.message
                        ? error.message
                        : "No se pudo eliminar la línea",
                    "error",
                    3500
                );
            }
        },
        [currentCompany?.id, loadOrderAndContext, saleOrderDetail, token]
    );

    const handleConfirmed = useCallback(
        (result: IFSaleOrderLifecycle) => {
            setIsConfirmModalOpen(false);
            setPrepNotice(
                result.prepSkippedReason
                    ? { orderId: result.saleOrderId, reason: result.prepSkippedReason }
                    : null
            );
            notify("Pedido confirmado", "success", 2500);
            void loadOrderAndContext(result.saleOrderId, false);
        },
        [loadOrderAndContext]
    );

    const handlePrepGenerated = useCallback(
        (result: IFSaleOrderLifecycle) => {
            setIsGeneratePrepOpen(false);
            setPrepNotice(
                result.prepSkippedReason
                    ? { orderId: result.saleOrderId, reason: result.prepSkippedReason }
                    : null
            );
            const transfersCount = result.prepTransfers?.length ?? 0;
            const backordersCount = result.backorderIds?.length ?? 0;
            const msg =
                transfersCount > 0
                    ? result.partial && backordersCount > 0
                        ? `Preparación parcial generada (${transfersCount} transferencia/s, ${backordersCount} pendiente/s)`
                        : `Preparación generada (${transfersCount} transferencia/s)`
                    : result.message || "Preparación procesada";
            notify(msg, "success", 3500);
            void loadOrderAndContext(result.saleOrderId, false);
        },
        [loadOrderAndContext]
    );

    const handleCancelOrder = async () => {
        if (!saleOrderDetail || !token || cancelling) return;
        const accepted = await confirmDialog({
            title: "Cancelar pedido",
            message: `¿Cancelar el pedido ${saleOrderDetail.name}?`,
            confirmText: "Cancelar pedido",
            cancelText: "Volver",
        });
        if (!accepted) return;

        setCancelling(true);
        try {
            await saleOrdersService.cancel(saleOrderDetail.id, token, currentCompany?.id);
            setPrepNotice(null);
            notify("Pedido cancelado", "success", 2500);
        } catch (error) {
            notify(parseSaleOrderError(error, "No se pudo cancelar el pedido").message, "error", 4500);
        } finally {
            setCancelling(false);
        }
        await loadOrderAndContext(saleOrderDetail.id, false);
    };

    const contextLinesById = useMemo(() => {
        const map: Record<string, IFSaleOrderPricingContext["lines"][number]> = {};
        for (const ln of pricingContext?.lines || []) {
            map[ln.lineId] = ln;
        }
        return map;
    }, [pricingContext]);

    const actions = useMemo(
        () => [
            {
                icon: "edit",
                hint: "Cotizar / Cambiar lista de línea",
                onClick: (data: IFSaleOrderLine) => {
                    setSelectedLine(data);
                    setIsLineModalOpen(true);
                },
                visible: () => canEditPricing,
            },
            {
                icon: "trash",
                hint: "Eliminar línea",
                onClick: (data: IFSaleOrderLine) => void handleDeleteLine(data),
                visible: () => canEditPricing,
            },
            {
                icon: "warning",
                hint: "Marcar como faltante",
                onClick: (data: IFSaleOrderLine) => {
                    setBackorderLineId(data.id);
                    setIsBackorderModalOpen(true);
                },
                visible: () => canModify,
            },
        ],
        [canEditPricing, canModify, handleDeleteLine]
    );

    const columns: IGenericDataGridColumn[] = useMemo(
        () => [
            { dataField: 'id', caption: 'ID', visible: false, allowEditing: false },
            { dataField: 'name', caption: 'Línea / Producto', allowEditing: false },
            { dataField: 'productUomQty', caption: 'Cantidad', dataType: 'number', allowEditing: false, width: 100 },
            { dataField: 'uomName', caption: 'UdM', allowEditing: false, width: 90 },
            {
                dataField: 'pricelistId',
                caption: 'Lista Aplicada',
                allowEditing: false,
                calculateDisplayValue: (row: IFSaleOrderLine) => {
                    const ctxLine = contextLinesById[row.id];
                    const effId = row.pricelistId || ctxLine?.effectivePricelistId || "";
                    if (!effId) return "Regular";
                    const neg = pricingContext?.negotiableOptions?.find(
                        (o) => o.pricelistId === effId
                    );
                    if (neg) return `${neg.name} (Neg.)`;
                    return pricelistNameMap[effId] || "Regular";
                },
            },
            { dataField: 'priceUnit', caption: 'Precio Unitario', dataType: 'number', format: 'currency', allowEditing: false },
            {
                dataField: 'referenceUnitPrice',
                caption: 'PVP Sugerido',
                dataType: 'number',
                allowEditing: false,
                calculateCellValue: (row: IFSaleOrderLine) =>
                    contextLinesById[row.id]?.referenceUnitPrice ?? null,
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
                calculateCellValue: (row: IFSaleOrderLine) =>
                    contextLinesById[row.id]?.referenceDiffUnit ?? null,
                cellRender: (cellInfo: any) => {
                    const val = cellInfo.value;
                    if (val === null || val === undefined) {
                        return <span className="text-main/40">—</span>;
                    }
                    const cls =
                        val > 0
                            ? "text-amber-500 font-semibold"
                            : val < 0
                              ? "text-emerald-500 font-semibold"
                              : "text-main/70";
                    return (
                        <span className={cls}>
                            {val > 0 ? "+" : ""}
                            {formatPrice(val)}
                        </span>
                    );
                },
            },
            { dataField: 'discountTotalLine', caption: 'Descuento', dataType: 'number', format: 'currency', allowEditing: false },
            { dataField: 'priceSubtotal', caption: 'Subtotal', dataType: 'number', format: 'currency', allowEditing: false },
        ],
        [contextLinesById, pricelistNameMap, pricingContext?.negotiableOptions]
    );

    const detailTabs: ITabItem[] = useMemo(() => {
        if (!visibleDetail) return [];
        return [
            {
                id: "lines",
                label: "Líneas",
                content: (
                    <div className="w-full h-full min-h-0 p-2">
                        <GenericDataGrid
                            ref={gridRef}
                            gridId="saleorderdetail-grid"
                            keyExpr="id"
                            dataSource={visibleDetail.lines}
                            remoteOperations={false}
                            columns={columns}
                            actions={canEditPricing || canModify ? actions : undefined}
                            allowColumnReordering={true}
                            allowColumnResizing={true}
                            showBorders={true}
                            rowAlternationEnabled={true}
                            hoverStateEnabled={true}
                            paging={{ enabled: true, pageSize: 50, pageSizes: [20, 50, 100] }}
                            sorting={{ mode: "multiple" }}
                            filterRow={true}
                            headerFilter={true}
                            searchPanel={{
                                visible: true,
                                width: 350,
                                placeholder: "Buscar líneas...",
                                highlightSearchText: true,
                            }}
                            noDataText={
                                isDetailLoading
                                    ? "Cargando líneas..."
                                    : "El pedido no tiene líneas registradas"
                            }
                            selection={{ mode: "none" }}
                            editing={{
                                mode: "cell",
                                allowAdding: canEditPricing,
                                allowUpdating: false,
                                allowDeleting: false,
                                useIcons: true,
                                onAdd: () => {
                                    setSelectedLine(null);
                                    setIsLineModalOpen(true);
                                },
                            }}
                            summary={{
                                totalItems: [
                                    {
                                        column: "id",
                                        summaryType: "count",
                                        displayFormat: "Total: {0} líneas",
                                    },
                                ],
                            }}
                            scrolling={{ mode: "standard" }}
                            height="100%"
                            onToolbarPreparing={(e) => {
                                e.toolbarOptions.items.unshift({
                                    location: "after",
                                    widget: "dxButton",
                                    options: {
                                        icon: "refresh",
                                        hint: "Actualizar",
                                        disabled: isDetailLoading,
                                        onClick: () =>
                                            void loadOrderAndContext(visibleDetail.id, false),
                                    },
                                });
                            }}
                        />
                    </div>
                ),
            },
            {
                id: "backorders",
                label: "Faltantes",
                content: (
                    <SaleOrderBackordersPanel
                        saleOrderId={visibleDetail.id}
                        lines={visibleDetail.lines}
                        canModify={canModify}
                        reloadToken={backordersReloadToken}
                    />
                ),
            },
        ];
    }, [
        visibleDetail,
        columns,
        actions,
        canEditPricing,
        canModify,
        isDetailLoading,
        loadOrderAndContext,
        backordersReloadToken,
    ]);

    const failedLoadTabs: ITabItem[] = useMemo(() => {
        if (!id || !detailLoadError) return [];
        return [
            {
                id: "lines",
                label: "Líneas",
                content: (
                    <div className="w-full h-full min-h-0 p-2">
                        <GenericDataGrid
                            gridId="saleorderdetail-grid-error"
                            keyExpr="id"
                            dataSource={[]}
                            remoteOperations={false}
                            columns={columns}
                            allowColumnReordering={true}
                            allowColumnResizing={true}
                            showBorders={true}
                            rowAlternationEnabled={true}
                            hoverStateEnabled={true}
                            paging={{ enabled: true, pageSize: 50, pageSizes: [20, 50, 100] }}
                            sorting={{ mode: "multiple" }}
                            filterRow={true}
                            headerFilter={true}
                            searchPanel={{
                                visible: true,
                                width: 350,
                                placeholder: "Buscar líneas...",
                                highlightSearchText: true,
                            }}
                            noDataText="No se pudieron cargar las líneas. Usá Actualizar para reintentar."
                            selection={{ mode: "none" }}
                            scrolling={{ mode: "standard" }}
                            height="100%"
                            onToolbarPreparing={(e) => {
                                e.toolbarOptions.items.unshift({
                                    location: "after",
                                    widget: "dxButton",
                                    options: {
                                        icon: "refresh",
                                        hint: "Actualizar",
                                        disabled: isDetailLoading,
                                        onClick: () => void loadOrderAndContext(id, true),
                                    },
                                });
                            }}
                        />
                    </div>
                ),
            },
            {
                id: "backorders",
                label: "Faltantes",
                content: (
                    <SaleOrderBackordersPanel
                        saleOrderId={id}
                        lines={[]}
                        canModify={canModify}
                    />
                ),
            },
        ];
    }, [id, detailLoadError, columns, canModify, isDetailLoading, loadOrderAndContext]);

    return (
        <div className="flex flex-col w-full h-full min-h-0 gap-y-1.5 overflow-hidden rounded-dx font-sans">
            <SectionHeader title={headerTitle}>
                <p className="text-xs text-main/50">
                    Buscá un pedido para consultar su encabezado, líneas y acciones de ciclo de vida.
                </p>
            </SectionHeader>

            <div className="flex-1 flex flex-col min-h-0 gap-1.5 overflow-hidden">
                <div className="w-full flex items-center gap-2 shrink-0">
                    <div className="flex-1 min-w-0">
                        <SaleOrderDetailSearch
                            key={`${searchScope}:${id ? "selected" : "empty"}`}
                            value={id || null}
                            orders={saleOrders}
                            selectedLabel={selectedLabel}
                            disabled={authLoading || !token}
                        />
                    </div>
                    {visibleDetail && (canCancel || canGeneratePrep || canEditPricing) && (
                        <div className="flex shrink-0 items-center gap-2">
                            {canCancel && (
                                <Button
                                    text={cancelling ? "Cancelando..." : "Cancelar pedido"}
                                    type="danger"
                                    stylingMode="outlined"
                                    onClick={() => void handleCancelOrder()}
                                    disabled={cancelling}
                                />
                            )}
                            {canGeneratePrep && (
                                <Button
                                    text="Generar preparación"
                                    type="default"
                                    stylingMode="contained"
                                    onClick={() => setIsGeneratePrepOpen(true)}
                                    disabled={cancelling}
                                    className="!bg-focus-300 !text-variant"
                                />
                            )}
                            {canEditPricing && (
                                <Button
                                    text="Confirmar pedido"
                                    type="default"
                                    stylingMode="contained"
                                    onClick={() => setIsConfirmModalOpen(true)}
                                    disabled={cancelling || savingHeader}
                                    className="!bg-focus-300 !text-variant"
                                />
                            )}
                        </div>
                    )}
                </div>

                <div className="flex-1 min-h-0 overflow-hidden flex flex-col gap-y-2">
                {showInitialLoader ? (
                    <div className="h-full flex items-center justify-center rounded-dx border border-main/10 bg-primary-950/30 min-h-[300px]">
                        <p className="text-main/50 text-sm animate-pulse">Cargando detalles...</p>
                    </div>
                ) : !id ? (
                    <GenericEmpty
                        title="Ningún pedido seleccionado"
                        description="Utilizá el buscador de arriba para abrir el detalle."
                    />
                ) : detailLoadError && !visibleDetail ? (
                    <div className="w-full flex-1 min-h-0 overflow-hidden flex flex-col">
                        <GenericTabs
                            variant="folder"
                            defaultTabId="lines"
                            keepMounted
                            tabs={failedLoadTabs}
                            containerClassName="flex flex-col w-full h-full min-h-0"
                            headerClassName="flex items-stretch gap-0 w-full shrink-0 relative z-[1] bg-primary-500/20 border border-main/20 border-b-0 rounded-t-dx"
                            contentClassName="flex-1 min-h-0 overflow-hidden flex flex-col relative bg-primary-500 border border-main/20 rounded-b-dx"
                        />
                    </div>
                ) : visibleDetail ? (
                    <>
                        {prepNotice?.orderId === visibleDetail.id && (
                            <div
                                role="status"
                                className="w-full rounded-dx border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-main flex flex-wrap items-center justify-between gap-2"
                            >
                                <div>
                                    <span className="font-semibold">
                                        El pedido quedó confirmado sin preparación.
                                    </span>{" "}
                                    {getSaleOrderCodeMessage(prepNotice.reason)}
                                </div>
                                {canGeneratePrep && (
                                    <Button
                                        text="Generar preparación"
                                        type="default"
                                        stylingMode="outlined"
                                        onClick={() => setIsGeneratePrepOpen(true)}
                                    />
                                )}
                            </div>
                        )}

                        <SaleOrderDetailHeader
                            order={visibleDetail}
                            pricingContext={pricingContext}
                            referenceOptions={referenceOptions}
                            pricelistNameMap={pricelistNameMap}
                            canEditPricing={canEditPricing}
                            savingHeader={savingHeader}
                            onChangeHeaderPricelist={handleChangeHeaderPricelist}
                            onChangeHeaderReference={handleChangeHeaderReference}
                        />

                        <AdviseFacturasPanel saleOrderId={visibleDetail.id} />

                        <div className="w-full flex-1 min-h-0 overflow-hidden flex flex-col">
                            <GenericTabs
                                variant="folder"
                                defaultTabId="lines"
                                keepMounted
                                tabs={detailTabs}
                                containerClassName="flex flex-col w-full h-full min-h-0"
                                headerClassName="flex items-stretch gap-0 w-full shrink-0 relative z-[1] bg-primary-500/20 border border-main/20 border-b-0 rounded-t-dx"
                                contentClassName="flex-1 min-h-0 overflow-hidden flex flex-col relative bg-primary-500 border border-main/20 rounded-b-dx"
                            />
                        </div>

                        <ConfirmSaleOrderModal
                            isOpen={isConfirmModalOpen}
                            saleOrderId={visibleDetail.id}
                            saleOrderName={visibleDetail.name}
                            onClose={() => setIsConfirmModalOpen(false)}
                            onConfirmed={handleConfirmed}
                            onNotConfirmable={() => void loadOrderAndContext(visibleDetail.id, false)}
                        />

                        <GeneratePrepModal
                            isOpen={isGeneratePrepOpen}
                            saleOrderId={visibleDetail.id}
                            saleOrderName={visibleDetail.name}
                            onClose={() => setIsGeneratePrepOpen(false)}
                            onGenerated={handlePrepGenerated}
                        />

                        <SaleOrderLinePricingModal
                            isOpen={isLineModalOpen}
                            saleOrderId={visibleDetail.id}
                            line={selectedLine}
                            referenceOptions={referenceOptions}
                            pricelistNameMap={pricelistNameMap}
                            onClose={() => setIsLineModalOpen(false)}
                            onHidden={() => setSelectedLine(null)}
                            onSuccess={() => loadOrderAndContext(visibleDetail.id, false)}
                        />

                        <BackorderFormModal
                            key={`backorder-line-${backorderLineId ?? "none"}`}
                            isOpen={isBackorderModalOpen}
                            mode="create"
                            lines={visibleDetail.lines}
                            backorder={null}
                            initialLineId={backorderLineId}
                            lineReadOnly
                            onClose={() => setIsBackorderModalOpen(false)}
                            onHidden={() => setBackorderLineId(null)}
                            onSuccess={() => setBackordersReloadToken((n) => n + 1)}
                        />
                    </>
                ) : null}
                </div>
            </div>
        </div>
    );
};

export default SaleOrderDetailClient;
