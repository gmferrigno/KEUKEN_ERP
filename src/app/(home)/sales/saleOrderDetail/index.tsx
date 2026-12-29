'use client';

import { canDo } from "@repo/access";
import { Button, confirmDialog, GenericDataGrid, HeaderSelectBox, IGenericDataGridColumn } from '@repo/devextreme';
import GenericEmpty from "@/components/GenericEmpty";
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
import { useSearchParams, useRouter } from 'next/navigation';
import { formatPrice } from "@/app/lib/utils/prittier";
import { SaleOrderDetailHeader } from "./components/SaleOrderDetailHeader";
import SaleOrderLinePricingModal from "./components/SaleOrderLinePricingModal";
import AdviseFacturasPanel from "./components/AdviseFacturasPanel";
import ConfirmSaleOrderModal from "./components/ConfirmSaleOrderModal";
import { getSaleOrderCodeMessage, parseSaleOrderError } from "@repo/erp-services/errors/saleOrders.errors";

const EDITABLE_STATES = new Set(["draft", "sent"]);
const CANCELLABLE_STATES = new Set(["draft", "sent", "sale"]);

const SaleOrderDetailClient = () => {
    const { token, currentCompany, permissions, isSuperAdmin } = useAuth();
    const searchParams = useSearchParams();
    const router = useRouter();
    const id = searchParams.get('id');
    const gridRef = useRef<any>(null);

    const [saleOrders, setSaleOrders] = useState<IFSaleOrder[]>([]);
    const [selectedSaleOrderId, setSelectedSaleOrderId] = useState<string | null>(id || null);
    const [saleOrderDetail, setSaleOrderDetail] = useState<IFSaleOrderDetail | null>(null);
    const [pricingContext, setPricingContext] = useState<IFSaleOrderPricingContext | null>(null);
    const [referenceOptions, setReferenceOptions] = useState<IFOptionItem[]>([]);
    const [pricelistNameMap, setPricelistNameMap] = useState<Record<string, string>>({});
    const [isDetailLoading, setIsDetailLoading] = useState(false);
    const [savingHeader, setSavingHeader] = useState(false);

    const [isLineModalOpen, setIsLineModalOpen] = useState(false);
    const [selectedLine, setSelectedLine] = useState<IFSaleOrderLine | null>(null);

    const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
    const [cancelling, setCancelling] = useState(false);
    const [prepNotice, setPrepNotice] = useState<{ orderId: string; reason: string } | null>(null);

    const canModify = useMemo(() => {
        if (isSuperAdmin) return true;
        return permissions ? canDo("modify", ["commercialPriceLists"], permissions) : false;
    }, [permissions, isSuperAdmin]);

    const isOrderEditable = Boolean(
        saleOrderDetail && EDITABLE_STATES.has((saleOrderDetail.state || "").toLowerCase())
    );
    const canEditPricing = canModify && isOrderEditable;
    const canCancel =
        canModify &&
        Boolean(saleOrderDetail && CANCELLABLE_STATES.has((saleOrderDetail.state || "").toLowerCase()));

    useEffect(() => {
        setSelectedSaleOrderId(id);
    }, [id]);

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
                const [detail, ctx] = await Promise.all([
                    saleOrdersService.getFullById(orderId, token, currentCompany?.id),
                    saleOrdersService
                        .getPricingContext(orderId, token, currentCompany?.id)
                        .catch(() => null),
                ]);
                setSaleOrderDetail(detail);
                setPricingContext(ctx);
            } catch (error: any) {
                const errorMessage =
                    error instanceof Error && error.message
                        ? error.message
                        : "Error al cargar el detalle del pedido";
                notify(errorMessage, "error", 3000);
                setSaleOrderDetail(null);
                setPricingContext(null);
            } finally {
                if (showSpinner) setIsDetailLoading(false);
            }
        },
        [token, currentCompany?.id]
    );

    useEffect(() => {
        if (!selectedSaleOrderId || !token) {
            setSaleOrderDetail(null);
            setPricingContext(null);
            return;
        }
        void loadOrderAndContext(selectedSaleOrderId, true);
    }, [selectedSaleOrderId, token, loadOrderAndContext]);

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
        ],
        [canEditPricing, handleDeleteLine]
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

    return (
        <div className="flex flex-col w-full min-w-full h-full rounded-dx font-sans overflow-hidden">
            <div className="w-full h-full flex flex-col gap-y-2">
                <div className="w-full flex flex-col items-end justify-between">
                    <div className="flex w-full items-center gap-4">
                        <div className="w-full">
                            <HeaderSelectBox
                                dataSource={saleOrders}
                                valueExpr="id"
                                displayExpr="name"
                                value={selectedSaleOrderId}
                                onValueChanged={(e) => {
                                    setSelectedSaleOrderId(e.value);
                                    if (e.value && e.value !== id) {
                                        router.push(`/sales/saleOrderDetail?id=${e.value}`);
                                    }
                                }}
                                placeholder="Seleccione un pedido de venta..."
                                searchEnabled={true}
                                showClearButton={true}
                                stylingMode="filled"
                            />
                        </div>
                        {!isDetailLoading && canCancel && (
                            <Button
                                text={cancelling ? "Cancelando..." : "Cancelar pedido"}
                                type="danger"
                                stylingMode="outlined"
                                onClick={() => void handleCancelOrder()}
                                disabled={cancelling}
                            />
                        )}
                        {!isDetailLoading && canEditPricing && (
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
                </div>

                {isDetailLoading && (
                    <div className="flex-1 flex items-center justify-center h-full min-h-[300px]">
                        <p className="text-main/60 text-sm animate-pulse">Cargando detalles...</p>
                    </div>
                )}

                {!isDetailLoading && !saleOrderDetail && (
                    <GenericEmpty
                        title="Sin pedido de venta seleccionado"
                        description="Seleccione un pedido de venta en el desplegable superior para consultar su encabezado y líneas asociadas."
                    />
                )}

                {!isDetailLoading && saleOrderDetail && (
                    <>
                        {prepNotice?.orderId === saleOrderDetail.id && (
                            <div
                                role="status"
                                className="w-full rounded-dx border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-main"
                            >
                                <span className="font-semibold">
                                    El pedido quedó confirmado sin preparación.
                                </span>{" "}
                                {getSaleOrderCodeMessage(prepNotice.reason)}
                            </div>
                        )}

                        <SaleOrderDetailHeader
                            order={saleOrderDetail}
                            pricingContext={pricingContext}
                            referenceOptions={referenceOptions}
                            pricelistNameMap={pricelistNameMap}
                            canEditPricing={canEditPricing}
                            savingHeader={savingHeader}
                            onChangeHeaderPricelist={handleChangeHeaderPricelist}
                            onChangeHeaderReference={handleChangeHeaderReference}
                        />

                        <AdviseFacturasPanel saleOrderId={saleOrderDetail.id} />

                        <div className="w-full flex-1 min-h-0">
                            <GenericDataGrid
                                ref={gridRef}
                                gridId="saleorderdetail-grid"
                                keyExpr="id"
                                dataSource={saleOrderDetail.lines}
                                remoteOperations={false}
                                columns={columns}
                                actions={canEditPricing ? actions : undefined}
                                allowColumnReordering={true}
                                allowColumnResizing={true}
                                showBorders={true}
                                rowAlternationEnabled={true}
                                hoverStateEnabled={true}
                                paging={{ enabled: true, pageSize: 50, pageSizes: [20, 50, 100] }}
                                sorting={{ mode: 'multiple' }}
                                filterRow={true}
                                headerFilter={true}
                                searchPanel={{
                                    visible: true,
                                    width: 350,
                                    placeholder: 'Buscar líneas...',
                                    highlightSearchText: true
                                }}
                                noDataText="El pedido no tiene líneas registradas"
                                selection={{ mode: 'none' }}
                                editing={{
                                    mode: 'cell',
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
                                            column: 'id',
                                            summaryType: 'count',
                                            displayFormat: 'Total: {0} líneas'
                                        },
                                    ],
                                }}
                                scrolling={{ mode: 'standard' }}
                            />
                        </div>

                        <ConfirmSaleOrderModal
                            isOpen={isConfirmModalOpen}
                            saleOrderId={saleOrderDetail.id}
                            saleOrderName={saleOrderDetail.name}
                            onClose={() => setIsConfirmModalOpen(false)}
                            onConfirmed={handleConfirmed}
                            onNotConfirmable={() => void loadOrderAndContext(saleOrderDetail.id, false)}
                        />

                        <SaleOrderLinePricingModal
                            isOpen={isLineModalOpen}
                            saleOrderId={saleOrderDetail.id}
                            line={selectedLine}
                            referenceOptions={referenceOptions}
                            pricelistNameMap={pricelistNameMap}
                            onClose={() => setIsLineModalOpen(false)}
                            onHidden={() => setSelectedLine(null)}
                            onSuccess={() => loadOrderAndContext(saleOrderDetail.id, false)}
                        />
                    </>
                )}
            </div>
        </div>
    );
};

export default SaleOrderDetailClient;
