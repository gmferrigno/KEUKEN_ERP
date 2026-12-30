/** Lee un campo de un record BE (snake) o FE (camel), sin tipado completo. */
export function pickField(
    row: Record<string, unknown> | null | undefined,
    ...keys: string[]
): unknown {
    if (!row) return null;
    for (const key of keys) {
        if (row[key] != null && row[key] !== "") return row[key];
    }
    return null;
}

export function asString(value: unknown, fallback = "—"): string {
    if (value == null || value === "") return fallback;
    return String(value);
}

export function asNumber(value: unknown): number | null {
    if (value == null || value === "") return null;
    const n = typeof value === "number" ? value : Number(value);
    return Number.isFinite(n) ? n : null;
}

export function asRecord(value: unknown): Record<string, unknown> | null {
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    return value as Record<string, unknown>;
}

export function asRows(value: unknown): Record<string, unknown>[] {
    if (!Array.isArray(value)) return [];
    return value.filter(
        (item): item is Record<string, unknown> => !!item && typeof item === "object"
    );
}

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

export function extractOrderId(payload: unknown): string | null {
    const row = asRecord(payload);
    if (!row) return null;
    const nested = asRecord(row.data) || asRecord(row.order) || asRecord(row.result);
    const id = pickField(row, "id", "order_id", "orderId")
        ?? (nested ? pickField(nested, "id", "order_id", "orderId") : null);
    return id != null ? String(id) : null;
}

export function normalizeOrder(payload: unknown): Record<string, unknown> | null {
    const row = asRecord(payload);
    if (!row) return null;
    const nested = asRecord(row.data) || asRecord(row.order) || asRecord(row.result);
    return nested || row;
}

export function extractLines(order: Record<string, unknown> | null | undefined): Record<string, unknown>[] {
    if (!order) return [];
    return asRows(pickField(order, "lines", "order_lines", "orderLines"));
}

/** Normaliza GET adjustments (array directo o envuelto). */
export function normalizeAdjustments(payload: unknown): Record<string, unknown>[] {
    if (Array.isArray(payload)) return asRows(payload);
    const row = asRecord(payload);
    if (!row) return [];
    return asRows(
        pickField(row, "items", "adjustments", "data", "results") ?? []
    );
}

export const EDITABLE_STATES = new Set(["draft", "sent"]);
export const CONFIRMABLE_STATES = new Set(["draft", "sent"]);
export const DONEABLE_STATES = new Set(["purchase"]);
export const CANCELABLE_STATES = new Set(["draft", "sent", "purchase"]);

export function isEditableState(state: unknown): boolean {
    return EDITABLE_STATES.has(String(state || "").toLowerCase());
}

export function getOrderState(order: Record<string, unknown> | null | undefined): string {
    return asString(pickField(order, "state", "status"), "").toLowerCase();
}

export function getOrderId(order: Record<string, unknown> | null | undefined): string {
    return asString(pickField(order, "id", "order_id", "orderId"), "");
}

export const STATE_LOOKUP = [
    { value: "draft", label: "Borrador" },
    { value: "sent", label: "Enviada" },
    { value: "purchase", label: "Confirmada" },
    { value: "done", label: "Cerrada" },
    { value: "cancel", label: "Cancelada" },
    { value: "cancelled", label: "Cancelada" },
];

export function stateLabel(state: unknown): string {
    const value = String(state || "").toLowerCase();
    return STATE_LOOKUP.find((s) => s.value === value)?.label || asString(state);
}
