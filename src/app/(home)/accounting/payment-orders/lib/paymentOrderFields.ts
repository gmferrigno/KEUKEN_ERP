export function asString(value: unknown, fallback = "—"): string {
    if (value == null || value === "") return fallback;
    return String(value);
}

export function asNumber(value: unknown): number | null {
    if (value == null || value === "") return null;
    const n = typeof value === "number" ? value : Number(value);
    return Number.isFinite(n) ? n : null;
}

export function sumAmounts(values: Array<number | string | null | undefined>): number {
    return values.reduce<number>((acc, v) => {
        const n = asNumber(v);
        return acc + (n ?? 0);
    }, 0);
}

/** Tolerancia para validar líneas ≈ medios + retenciones. */
export const AMOUNT_TOLERANCE = 0.01;

export function amountsBalance(
    linesTotal: number,
    meansTotal: number,
    withholdingsTotal: number
): boolean {
    return Math.abs(linesTotal - (meansTotal + withholdingsTotal)) <= AMOUNT_TOLERANCE;
}

export const PO_STATE_LOOKUP = [
    { value: "draft", label: "Borrador" },
    { value: "submitted", label: "Enviada" },
    { value: "authorized", label: "Autorizada" },
    { value: "rejected", label: "Rechazada" },
    { value: "cancelled", label: "Cancelada" },
    { value: "canceled", label: "Cancelada" },
];

export function stateLabel(state: unknown): string {
    const value = String(state || "").toLowerCase();
    return PO_STATE_LOOKUP.find((s) => s.value === value)?.label || asString(state);
}

export const EDITABLE_STATES = new Set(["draft"]);
export const SUBMITTABLE_STATES = new Set(["draft"]);
export const AUTHORIZABLE_STATES = new Set(["submitted"]);
export const REJECTABLE_STATES = new Set(["submitted"]);
export const CANCELABLE_STATES = new Set(["draft", "submitted"]);

export function formatMoney(value: unknown, currency = "ARS"): string {
    const n = asNumber(value);
    if (n == null) return "—";
    try {
        return new Intl.NumberFormat("es-AR", { style: "currency", currency }).format(n);
    } catch {
        return String(n);
    }
}

export function formatDate(value: unknown): string {
    if (value == null || value === "") return "—";
    const d = new Date(String(value));
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleDateString("es-AR");
}
