"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { HeaderSelectBox, type GenericSelectBoxRef } from "@repo/devextreme";
import type { IFSaleOrder } from "@repo/api-contracts/erp";

function navigateSaleOrderDetail(router: ReturnType<typeof useRouter>, orderId: string | null) {
    const url = orderId
        ? `/sales/saleOrderDetail?${new URLSearchParams({ id: orderId })}`
        : "/sales/saleOrderDetail";
    router.push(url);
}

interface SaleOrderDetailSearchProps {
    value: string | null;
    orders: IFSaleOrder[];
    /** Nombre conocido (detalle cargado o item del listado). */
    selectedLabel?: string | null;
    /** Bloquea búsqueda/cambio mientras se carga el detalle. */
    disabled?: boolean;
}

/** Selector de cabecera con la misma UX de clear/lock/loader que productDetail. */
export default function SaleOrderDetailSearch({
    value,
    orders,
    selectedLabel,
    disabled = false,
}: SaleOrderDetailSearchProps) {
    const router = useRouter();
    const [selectedValue, setSelectedValue] = useState<string | null>(value);
    const [pinnedLabel, setPinnedLabel] = useState<string | null>(selectedLabel ?? null);
    const selectBoxRef = useRef<GenericSelectBoxRef>(null);

    useEffect(() => {
        const next = value || null;
        setSelectedValue(next);
        if (!next) {
            setPinnedLabel(null);
            selectBoxRef.current?.reset?.();
            selectBoxRef.current?.option?.("value", null);
            selectBoxRef.current?.option?.("text", "");
        }
    }, [value]);

    useEffect(() => {
        if (selectedLabel) setPinnedLabel(selectedLabel);
    }, [selectedLabel]);

    const effectiveLabel =
        selectedLabel ||
        pinnedLabel ||
        orders.find((o) => o.id === selectedValue)?.name ||
        null;

    // Sin label aún (entrada por URL): no bindear el id al SelectBox.
    const selectValue = effectiveLabel ? selectedValue : null;

    const dataSource = useMemo(() => {
        if (!selectedValue || !effectiveLabel) return orders;
        if (orders.some((o) => o.id === selectedValue)) return orders;
        return [{ id: selectedValue, name: effectiveLabel } as IFSaleOrder, ...orders];
    }, [orders, selectedValue, effectiveLabel]);

    return (
        <div className="w-full min-w-0 shrink-0">
            <HeaderSelectBox
                ref={selectBoxRef}
                dataSource={dataSource}
                valueExpr="id"
                displayExpr="name"
                value={selectValue}
                disabled={disabled || Boolean(value && !effectiveLabel)}
                searchEnabled={true}
                showClearButton={true}
                stylingMode="filled"
                inputAttr={{ autoComplete: "off" }}
                onInitialized={(e: { component?: { option?: (name: string, value?: unknown) => void } }) => {
                    if (!selectValue) {
                        e.component?.option?.("value", null);
                        e.component?.option?.("text", "");
                    }
                }}
                onValueChanged={(e) => {
                    if (!e.event || disabled || e.value === selectedValue) return;
                    const item = e.component?.option?.("selectedItem") as IFSaleOrder | null | undefined;
                    setPinnedLabel(item?.name?.trim() || null);
                    setSelectedValue(e.value || null);
                    navigateSaleOrderDetail(router, e.value || null);
                }}
                placeholder={
                    value && !effectiveLabel
                        ? "Cargando pedido..."
                        : "Seleccione un pedido de venta..."
                }
            />
        </div>
    );
}
