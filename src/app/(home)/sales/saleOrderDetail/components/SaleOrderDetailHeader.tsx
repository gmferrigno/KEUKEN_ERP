import { useMemo } from "react";
import {
    IFOptionItem,
    IFSaleOrderDetail,
    IFSaleOrderPricingContext,
} from "@repo/api-contracts/erp";
import { SelectBox } from "@repo/devextreme";
import { formatPrice } from "@/app/lib/utils/prittier";

interface HeaderFieldProps {
    label: string;
    value: React.ReactNode;
    valueClassName?: string;
}

const HeaderField = ({
    label,
    value,
    valueClassName = "text-main font-semibold",
}: HeaderFieldProps) => (
    <div className="flex flex-col gap-y-0.5">
        <span className="text-main/60 font-medium text-xs">{label}</span>
        <span className={valueClassName}>{value}</span>
    </div>
);

interface SaleOrderDetailHeaderProps {
    order: IFSaleOrderDetail;
    pricingContext?: IFSaleOrderPricingContext | null;
    referenceOptions?: IFOptionItem[];
    pricelistNameMap?: Record<string, string>;
    canEditPricing?: boolean;
    savingHeader?: boolean;
    onChangeHeaderPricelist?: (pricelistId: string) => void;
    onChangeHeaderReference?: (referencePricelistId: string | null) => void;
}

export const SaleOrderDetailHeader = ({
    order,
    pricingContext,
    referenceOptions = [],
    pricelistNameMap = {},
    canEditPricing = false,
    savingHeader = false,
    onChangeHeaderPricelist,
    onChangeHeaderReference,
}: SaleOrderDetailHeaderProps) => {
    const stateMap: Record<string, string> = {
        draft: "Borrador",
        sent: "Enviado",
        sale: "Venta",
        cancel: "Cancelado",
    };

    const headerPricelistOptions = useMemo(() => {
        if (!pricingContext) return [];
        const list: Array<{ id: string; label: string }> = [];
        if (pricingContext.regularPricelistId) {
            const regName =
                pricelistNameMap[pricingContext.regularPricelistId] ||
                (order.pricelistId === pricingContext.regularPricelistId
                    ? order.pricelistName
                    : "") ||
                "Lista Regular";
            list.push({
                id: pricingContext.regularPricelistId,
                label: `${regName} (Regular)`,
            });
        }
        for (const opt of pricingContext.negotiableOptions || []) {
            if (!list.some((x) => x.id === opt.pricelistId)) {
                list.push({
                    id: opt.pricelistId,
                    label: `${opt.name} (Negociable)`,
                });
            }
        }
        return list;
    }, [order.pricelistId, order.pricelistName, pricelistNameMap, pricingContext]);

    const effectiveHeaderPlId =
        pricingContext?.effectivePricelistId || order.pricelistId || null;
    const effectiveHeaderPlLabel =
        (effectiveHeaderPlId && pricelistNameMap[effectiveHeaderPlId]) ||
        order.pricelistName ||
        effectiveHeaderPlId ||
        "—";

    const effectiveRefPlId =
        order.referencePricelistId || pricingContext?.referencePricelistId || null;
    const effectiveRefLabel =
        (effectiveRefPlId &&
            (pricelistNameMap[effectiveRefPlId] ||
                referenceOptions.find((o) => o.id === effectiveRefPlId)?.label)) ||
        order.referencePricelistName ||
        (effectiveRefPlId ? effectiveRefPlId : "—");

    return (
        <div className="w-full grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 p-4 mb-1.5 bg-primary-500 border border-main/10 rounded-dx text-sm">
            <HeaderField label="Nombre del Pedido" value={order.name} />
            <HeaderField
                label="Cliente"
                value={`${order.customerName} (${order.customerCode})`}
            />
            <HeaderField label="Canal de Venta" value={order.salesChannelName || "-"} />
            <HeaderField label="Plataforma" value={order.platformName || "-"} />
            <HeaderField
                label="Fecha de Orden"
                value={
                    order.dateOrder
                        ? new Date(order.dateOrder).toLocaleDateString()
                        : "-"
                }
            />
            <HeaderField
                label="Estado del Pedido"
                value={stateMap[order.state] || order.state}
                valueClassName={`inline-flex self-start px-2 py-0.5 rounded text-xs font-semibold ${
                    order.state === "sale"
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400"
                        : "bg-gray-100 text-gray-800 dark:bg-gray-800/30 dark:text-gray-400"
                }`}
            />
            <HeaderField
                label="Estado de Facturación"
                value={order.invoiceStatus || "-"}
            />
            <HeaderField label="Sucursal" value={order.branchName || "-"} />

            <div className="flex flex-col gap-y-1">
                <span className="text-main/60 font-medium text-xs">
                    Lista de Precios{" "}
                    {pricingContext?.negotiationAvailable ? "(Negociación hab.)" : ""}
                </span>
                {canEditPricing && headerPricelistOptions.length > 0 ? (
                    <SelectBox
                        items={headerPricelistOptions}
                        valueExpr="id"
                        displayExpr="label"
                        value={effectiveHeaderPlId}
                        onValueChanged={(e) => {
                            if (!e.event || !e.value) return;
                            onChangeHeaderPricelist?.(String(e.value));
                        }}
                        disabled={savingHeader}
                        stylingMode="filled"
                        width="100%"
                    />
                ) : (
                    <span className="text-main font-semibold">
                        {effectiveHeaderPlLabel}
                    </span>
                )}
            </div>

            <div className="flex flex-col gap-y-1">
                <span className="text-main/60 font-medium text-xs">
                    Lista Referencia (PVP)
                </span>
                {canEditPricing ? (
                    <SelectBox
                        items={referenceOptions}
                        valueExpr="id"
                        displayExpr="label"
                        value={effectiveRefPlId}
                        onValueChanged={(e) => {
                            if (!e.event) return;
                            onChangeHeaderReference?.(e.value ? String(e.value) : null);
                        }}
                        placeholder="Automática (segmento/política)"
                        showClearButton={true}
                        searchEnabled={true}
                        disabled={savingHeader}
                        stylingMode="filled"
                        width="100%"
                    />
                ) : (
                    <span className="text-main font-semibold">{effectiveRefLabel}</span>
                )}
            </div>

            <HeaderField
                label="Total Bruto"
                value={formatPrice(order.amountGross)}
            />
            <HeaderField
                label="Monto Total"
                value={formatPrice(order.amountTotal)}
                valueClassName="text-focus-300 font-bold"
            />
        </div>
    );
};
