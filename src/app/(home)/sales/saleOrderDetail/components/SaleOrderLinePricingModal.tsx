"use client";

import { useCallback, useEffect, useState } from "react";
import { Popup } from "devextreme-react/popup";
import { NumberBox } from "devextreme-react/number-box";
import notify from "devextreme/ui/notify";
import { Button, SelectBox } from "@repo/devextreme";
import ProductOptionsSelect from "@repo/domain-ui/products/shared/components/ProductOptionsSelect";
import ItemOptionsSelect from "@repo/domain-ui/products/shared/components/ItemOptionsSelect";
import {
    IFOptionItem,
    IFSaleOrderLine,
    IFSaleOrderPriceOption,
} from "@repo/api-contracts/erp";
import { saleOrdersService } from "@repo/erp-services/priceLists/saleOrders.service";
import { useAuth } from "@/contexts/AuthContext";
import { formatPercent, formatPrice } from "@/app/lib/utils/prittier";

interface SaleOrderLinePricingModalProps {
    isOpen: boolean;
    saleOrderId: string;
    line: IFSaleOrderLine | null;
    referenceOptions: IFOptionItem[];
    pricelistNameMap: Record<string, string>;
    onClose: () => void;
    onHidden?: () => void;
    onSuccess: () => Promise<void> | void;
}

const INHERIT_HEADER = "__HEADER__";

/** Alta o edición de línea de pedido con cotización de alternativas negociables (price-options). */
export default function SaleOrderLinePricingModal({
    isOpen,
    saleOrderId,
    line,
    referenceOptions,
    pricelistNameMap,
    onClose,
    onHidden,
    onSuccess,
}: SaleOrderLinePricingModalProps) {
    const { token, currentCompany } = useAuth();
    const isEdit = Boolean(line);

    const [productId, setProductId] = useState<string>("");
    const [itemId, setItemId] = useState<string>("");
    const [qty, setQty] = useState<number>(1);
    const [selectedPricelistId, setSelectedPricelistId] = useState<string>(INHERIT_HEADER);
    const [referencePricelistId, setReferencePricelistId] = useState<string | null>(null);
    const [priceOptions, setPriceOptions] = useState<IFSaleOrderPriceOption[]>([]);
    const [loadingOptions, setLoadingOptions] = useState(false);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!isOpen) return;
        if (line) {
            setProductId("");
            setItemId(line.itemId);
            setQty(Math.max(0.01, line.productUomQty || 1));
            setSelectedPricelistId(line.pricelistId || INHERIT_HEADER);
            setReferencePricelistId(line.referencePricelistId || null);
        } else {
            setProductId("");
            setItemId("");
            setQty(1);
            setSelectedPricelistId(INHERIT_HEADER);
            setReferencePricelistId(null);
            setPriceOptions([]);
        }
    }, [isOpen, line]);

    useEffect(() => {
        if (!isOpen || !token || !saleOrderId || !itemId || qty <= 0) {
            setPriceOptions([]);
            return;
        }
        let cancelled = false;
        const timer = setTimeout(() => {
            setLoadingOptions(true);
            saleOrdersService
                .getPriceOptions(saleOrderId, itemId, token, {
                    qty,
                    presentationId: line?.presentationId || null,
                    companyId: currentCompany?.id,
                })
                .then((res) => {
                    if (!cancelled) {
                        setPriceOptions(res.options || []);
                    }
                })
                .catch(() => {
                    if (!cancelled) setPriceOptions([]);
                })
                .finally(() => {
                    if (!cancelled) setLoadingOptions(false);
                });
        }, 250);

        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [isOpen, token, saleOrderId, itemId, qty, line?.presentationId, currentCompany?.id]);

    const handleSave = useCallback(async () => {
        if (!token || !saleOrderId) return;
        if (!itemId) {
            notify("Seleccione un ítem para la línea", "warning", 3000);
            return;
        }
        if (!qty || qty <= 0) {
            notify("La cantidad debe ser mayor a 0", "warning", 3000);
            return;
        }

        const effectiveLinePl =
            selectedPricelistId === INHERIT_HEADER ? null : selectedPricelistId;

        setSaving(true);
        try {
            if (isEdit && line) {
                const hadRef = Boolean(line.referencePricelistId);
                const nextRef = referencePricelistId || null;
                await saleOrdersService.updateLine(
                    saleOrderId,
                    line.id,
                    {
                        productUomQty: qty,
                        pricelistId: effectiveLinePl,
                        ...(nextRef
                            ? { referencePricelistId: nextRef }
                            : hadRef
                              ? { clearReferencePricelist: true }
                              : {}),
                    },
                    token,
                    currentCompany?.id
                );
                notify("Línea actualizada", "success", 2500);
            } else {
                await saleOrdersService.addLine(
                    saleOrderId,
                    {
                        itemId,
                        productUomQty: qty,
                        pricelistId: effectiveLinePl,
                        ...(referencePricelistId
                            ? { referencePricelistId }
                            : {}),
                    },
                    token,
                    currentCompany?.id
                );
                notify("Línea agregada al pedido", "success", 2500);
            }
            await onSuccess();
            onClose();
        } catch (error: any) {
            console.error("Error saving sale order line:", error);
            notify(
                error instanceof Error && error.message
                    ? error.message
                    : "No se pudo guardar la línea del pedido",
                "error",
                4000
            );
        } finally {
            setSaving(false);
        }
    }, [
        currentCompany?.id,
        isEdit,
        itemId,
        line,
        onClose,
        onSuccess,
        qty,
        referencePricelistId,
        saleOrderId,
        selectedPricelistId,
        token,
    ]);

    return (
        <Popup
            visible={isOpen}
            onHiding={() => {
                if (!saving) onClose();
            }}
            onHidden={onHidden}
            dragEnabled={false}
            hideOnOutsideClick={!saving}
            showCloseButton={!saving}
            showTitle={true}
            title={
                isEdit
                    ? "Cotización y Lista de la Línea"
                    : "Agregar Línea al Pedido"
            }
            width={640}
            height="auto"
            className="rounded-dx"
        >
            <div className="flex flex-col gap-4 p-2 max-h-[78vh] overflow-y-auto custom-scrollbar">
                {isEdit && line ? (
                    <div className="rounded-dx bg-main/5 border border-main/10 px-3 py-2 text-sm">
                        <div className="font-semibold text-main">{line.name}</div>
                        {line.itemSku && (
                            <div className="text-xs text-main/60">
                                SKU: {line.itemSku}
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="flex flex-col gap-1.5">
                            <label className="text-sm font-medium text-main/80">
                                Producto *
                            </label>
                            <ProductOptionsSelect
                                token={token}
                                companyId={currentCompany?.id}
                                value={productId || null}
                                onValueChanged={(e) => {
                                    if (!e.event) return;
                                    setProductId(e.value ? String(e.value) : "");
                                    setItemId("");
                                }}
                                placeholder="Seleccione producto..."
                                dropDownOptions={{
                                    wrapperAttr: { class: "popup-menu-container" },
                                }}
                                width="100%"
                            />
                        </div>
                        <div className="flex flex-col gap-1.5">
                            <label className="text-sm font-medium text-main/80">
                                Ítem *
                            </label>
                            <ItemOptionsSelect
                                token={token}
                                companyId={currentCompany?.id}
                                productId={productId || null}
                                value={itemId || null}
                                onValueChanged={(e) => {
                                    if (!e.event) return;
                                    setItemId(e.value ? String(e.value) : "");
                                }}
                                placeholder="Seleccione variante..."
                                disabled={!productId}
                                dropDownOptions={{
                                    wrapperAttr: { class: "popup-menu-container" },
                                }}
                                width="100%"
                            />
                        </div>
                    </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1.5">
                        <label className="text-sm font-medium text-main/80">
                            Cantidad *
                        </label>
                        <NumberBox
                            value={qty}
                            onValueChanged={(e) => setQty(Number(e.value) || 1)}
                            min={0.01}
                            showSpinButtons={true}
                            stylingMode="filled"
                            width="100%"
                        />
                    </div>

                    <div className="flex flex-col gap-1.5">
                        <label className="text-sm font-medium text-main/80">
                            Lista Referencia (PVP en línea)
                        </label>
                        <SelectBox
                            items={referenceOptions}
                            valueExpr="id"
                            displayExpr="label"
                            value={referencePricelistId}
                            onValueChanged={(e) =>
                                setReferencePricelistId(e.value || null)
                            }
                            placeholder="Hereda del pedido / segmento"
                            showClearButton={true}
                            searchEnabled={true}
                            stylingMode="filled"
                            dropDownOptions={{
                                wrapperAttr: { class: "popup-menu-container" },
                            }}
                            width="100%"
                        />
                    </div>
                </div>

                <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                        <span className="text-sm font-medium text-main/80">
                            Opciones de Precio (Regular y Negociables)
                        </span>
                        {loadingOptions && (
                            <span className="text-xs text-main/50 animate-pulse">
                                Cotizando...
                            </span>
                        )}
                    </div>

                    <button
                        type="button"
                        onClick={() => setSelectedPricelistId(INHERIT_HEADER)}
                        className={`w-full text-left px-3 py-2 rounded-dx border text-xs transition-colors cursor-pointer ${
                            selectedPricelistId === INHERIT_HEADER
                                ? "border-focus-300 bg-focus-500/15 text-main font-semibold"
                                : "border-main/15 bg-main/5 text-main/80 hover:bg-main/10"
                        }`}
                    >
                        Heredar lista de la cabecera del pedido
                    </button>

                    {priceOptions.map((opt) => {
                        const isSelected = selectedPricelistId === opt.pricelistId;
                        const displayName =
                            opt.name ||
                            pricelistNameMap[opt.pricelistId] ||
                            (opt.regular ? "Lista Regular" : opt.code || opt.pricelistId);

                        return (
                            <button
                                key={opt.pricelistId}
                                type="button"
                                disabled={!opt.available}
                                onClick={() => setSelectedPricelistId(opt.pricelistId)}
                                className={`w-full text-left px-3 py-2.5 rounded-dx border transition-colors flex items-center justify-between gap-3 ${
                                    !opt.available
                                        ? "border-main/10 bg-main/5 opacity-50 cursor-not-allowed"
                                        : isSelected
                                          ? "border-focus-300 bg-focus-500/15 cursor-pointer"
                                          : "border-main/15 bg-main/5 hover:bg-main/10 cursor-pointer"
                                }`}
                            >
                                <div className="flex flex-col gap-0.5">
                                    <div className="flex items-center gap-2">
                                        <span className="text-sm font-semibold text-main">
                                            {displayName}
                                        </span>
                                        <span
                                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                                opt.regular
                                                    ? "bg-emerald-500/15 text-emerald-500"
                                                    : "bg-focus-300/20 text-focus-300"
                                            }`}
                                        >
                                            {opt.regular ? "Regular" : "Negociable"}
                                        </span>
                                    </div>
                                    {opt.discountDisplayName && (
                                        <span className="text-[11px] text-main/60">
                                            Dto: {opt.discountDisplayName} (
                                            {opt.discountDisplayScope === "footer"
                                                ? "pie"
                                                : "línea"}
                                            )
                                        </span>
                                    )}
                                </div>

                                <div className="text-right">
                                    {opt.available && opt.price !== null ? (
                                        <>
                                            <div className="text-sm font-bold text-main">
                                                {formatPrice(opt.price)}
                                            </div>
                                            <div className="text-[11px] text-main/60">
                                                c/IVA:{" "}
                                                {opt.priceWithTax !== null
                                                    ? formatPrice(opt.priceWithTax)
                                                    : "—"}
                                                {opt.marginOverCostPct !== null &&
                                                    ` · Mg ${formatPercent(opt.marginOverCostPct)}`}
                                            </div>
                                        </>
                                    ) : (
                                        <span className="text-xs text-main/50">
                                            Sin regla p/ cantidad
                                        </span>
                                    )}
                                </div>
                            </button>
                        );
                    })}
                </div>

                <div className="flex justify-end gap-2 mt-2 pt-3 border-t border-main/10">
                    <Button
                        text="Cancelar"
                        stylingMode="text"
                        onClick={onClose}
                        disabled={saving}
                    />
                    <Button
                        text={
                            saving
                                ? "Guardando..."
                                : isEdit
                                  ? "Aplicar Cambios"
                                  : "Agregar Línea"
                        }
                        type="default"
                        stylingMode="contained"
                        onClick={handleSave}
                        disabled={saving}
                        className="!bg-focus-300 !text-variant"
                    />
                </div>
            </div>
        </Popup>
    );
}
