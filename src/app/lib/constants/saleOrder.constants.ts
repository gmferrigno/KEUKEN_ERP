export const SALE_ORDER_STATES = [
    { id: "draft", name: "Borrador" },
    { id: "sent", name: "Enviado" },
    { id: "sale", name: "Confirmado" },
    { id: "done", name: "Facturado" },
    { id: "cancel", name: "Cancelado" },
];

const SALE_ORDER_STATE_DOTS: Record<string, string> = {
    draft: "bg-main/40",
    sent: "bg-amber-500",
    sale: "bg-emerald-500",
    done: "bg-blue-500",
    cancel: "bg-red-500",
};

export const SALE_ORDER_INVOICE_STATUSES = [
    { id: "no", name: "Sin facturar" },
    { id: "to_invoice", name: "Para Facturar" },
    { id: "invoiced", name: "Facturado" },
    { id: "partial", name: "Parcial" },
    { id: "upselling", name: "Sobre venta" },
];

const SALE_ORDER_INVOICE_STATUS_LABELS: Record<string, string> = Object.fromEntries(
    SALE_ORDER_INVOICE_STATUSES.map((s) => [s.id, s.name])
);

const SALE_ORDER_INVOICE_STATUS_DOTS: Record<string, string> = {
    no: "bg-main/40",
    to_invoice: "bg-amber-500",
    invoiced: "bg-emerald-500",
    partial: "bg-blue-500",
    upselling: "bg-violet-500",
};

export const getSaleOrderStateLabel = (state: string): string =>
    SALE_ORDER_STATES.find((s) => s.id === state)?.name ?? state;

/** Clase Tailwind del punto de color para el estado del pedido. */
export const getSaleOrderStateDot = (state: string): string =>
    SALE_ORDER_STATE_DOTS[state] ?? "bg-main/40";

export const getSaleOrderInvoiceStatusLabel = (status: string | null | undefined): string => {
    if (!status) return "Sin dato";
    return SALE_ORDER_INVOICE_STATUS_LABELS[status] ?? status;
};

export const getSaleOrderInvoiceStatusDot = (status: string | null | undefined): string => {
    if (!status) return "bg-main/40";
    return SALE_ORDER_INVOICE_STATUS_DOTS[status] ?? "bg-main/40";
};

export const CREDIT_OVERRIDE_SCOPE = "commercial:sale_orders:credit_override";

export const BACKORDER_STATES = [
    { id: "open", name: "Abierto" },
    { id: "promised", name: "Prometido" },
    { id: "fulfilled", name: "Cumplido" },
    { id: "cancelled", name: "Cancelado" },
];

export const getBackorderStateLabel = (state: string): string =>
    BACKORDER_STATES.find((s) => s.id === state)?.name ?? state;

export const isBackorderEditable = (state: string): boolean =>
    state === "open" || state === "promised";
