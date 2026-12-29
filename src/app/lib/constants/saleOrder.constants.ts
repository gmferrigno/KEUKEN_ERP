export const SALE_ORDER_STATES = [
    { id: "draft", name: "Borrador" },
    { id: "sent", name: "Enviado" },
    { id: "sale", name: "Confirmado" },
    { id: "done", name: "Facturado" },
    { id: "cancel", name: "Cancelado" },
];

const NEUTRAL_BADGE = "bg-gray-100 text-gray-800 dark:bg-gray-800/30 dark:text-gray-400";

const SALE_ORDER_STATE_BADGES: Record<string, string> = {
    sent: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400",
    sale: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400",
    done: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
    cancel: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
};

export const getSaleOrderStateLabel = (state: string): string =>
    SALE_ORDER_STATES.find((s) => s.id === state)?.name ?? state;

export const getSaleOrderStateBadge = (state: string): string =>
    SALE_ORDER_STATE_BADGES[state] ?? NEUTRAL_BADGE;

export const CREDIT_OVERRIDE_SCOPE = "commercial:sale_orders:credit_override";
