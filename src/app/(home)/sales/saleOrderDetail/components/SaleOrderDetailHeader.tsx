import { useMemo } from "react";
import {
    IFOptionItem,
    IFSaleOrderDetail,
    IFSaleOrderPricingContext,
} from "@repo/api-contracts/erp";
import { SelectBox } from "@repo/devextreme";
import { formatPrice } from "@/app/lib/utils/prittier";
import {
    getSaleOrderInvoiceStatusDot,
    getSaleOrderInvoiceStatusLabel,
    getSaleOrderStateDot,
    getSaleOrderStateLabel,
} from "@/app/lib/constants/saleOrder.constants";

interface HeaderFieldProps {
    label: string;
    value: React.ReactNode;
    valueClassName?: string;
}

const HeaderField = ({
    label,
    value,
    valueClassName = "text-main font-semibold text-sm",
}: HeaderFieldProps) => (
    <div className="flex flex-col gap-y-0.5 min-w-0">
        <span className="text-main/60 font-medium text-[11px] leading-tight">{label}</span>
        <span className={`truncate ${valueClassName}`}>{value}</span>
    </div>
);

const StatusDotValue = ({
    label,
    dotClassName,
}: {
    label: string;
    dotClassName: string;
}) => (
    <span className="inline-flex items-center gap-1.5 text-main font-semibold text-sm">
        <span className={`size-1.5 shrink-0 rounded-full ${dotClassName}`} aria-hidden />
        {label}
    </span>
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
        "Sin dato";

    const effectiveRefPlId =
        order.referencePricelistId || pricingContext?.referencePricelistId || null;
    const effectiveRefLabel =
        (effectiveRefPlId &&
            (pricelistNameMap[effectiveRefPlId] ||
                referenceOptions.find((o) => o.id === effectiveRefPlId)?.label)) ||
        order.referencePricelistName ||
        (effectiveRefPlId ? effectiveRefPlId : "Sin dato");

    return (
        <div className="w-full grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-x-3 gap-y-2.5 px-3 py-2.5 bg-primary-500 border border-main/10 rounded-dx">
            <HeaderField label="Pedido" value={order.name} />
            <HeaderField
                label="Cliente"
                value={`${order.customerName} (${order.customerCode})`}
            />
            <HeaderField label="Canal" value={order.salesChannelName || "Sin dato"} />
            <HeaderField label="Plataforma" value={order.platformName || "Sin dato"} />
            <HeaderField
                label="Fecha"
                value={
                    order.dateOrder
                        ? new Date(order.dateOrder).toLocaleDateString()
                        : "Sin dato"
                }
            />
            <HeaderField label="Sucursal" value={order.branchName || "Sin dato"} />

            <HeaderField
                label="Estado"
                value={
                    <StatusDotValue
                        label={getSaleOrderStateLabel(order.state)}
                        dotClassName={getSaleOrderStateDot(order.state)}
                    />
                }
            />
            <HeaderField
                label="Facturación"
                value={
                    <StatusDotValue
                        label={getSaleOrderInvoiceStatusLabel(order.invoiceStatus)}
                        dotClassName={getSaleOrderInvoiceStatusDot(order.invoiceStatus)}
                    />
                }
            />

            <div className="flex flex-col gap-y-0.5 min-w-0 col-span-2 sm:col-span-1">
                <span className="text-main/60 font-medium text-[11px] leading-tight">
                    Lista de precios
                    {pricingContext?.negotiationAvailable ? " · Negociación" : ""}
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
                        height={30}
                    />
                ) : (
                    <span className="text-main font-semibold text-sm truncate">
                        {effectiveHeaderPlLabel}
                    </span>
                )}
            </div>

            <div className="flex flex-col gap-y-0.5 min-w-0 col-span-2 sm:col-span-1">
                <span className="text-main/60 font-medium text-[11px] leading-tight">
                    Lista referencia (PVP)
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
                        placeholder="Automática"
                        showClearButton={true}
                        searchEnabled={true}
                        disabled={savingHeader}
                        stylingMode="filled"
                        width="100%"
                        height={30}
                    />
                ) : (
                    <span className="text-main font-semibold text-sm truncate">
                        {effectiveRefLabel}
                    </span>
                )}
            </div>

            <HeaderField
                label="Total bruto"
                value={formatPrice(order.amountGross)}
            />
            <HeaderField
                label="Monto total"
                value={formatPrice(order.amountTotal)}
                valueClassName="text-focus-300 font-bold text-sm"
            />
        </div>
    );
};
