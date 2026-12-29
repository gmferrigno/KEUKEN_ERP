/** Lee un campo de un record BE (snake) o FE (camel), sin asumir tipado completo. */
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

export function formatMoney(value: unknown, currency = "ARS"): string {
    const n = asNumber(value);
    if (n == null) return "—";
    return new Intl.NumberFormat("es-AR", { style: "currency", currency }).format(n);
}

export function formatDate(value: unknown): string {
    if (value == null || value === "") return "—";
    const d = new Date(String(value));
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleDateString("es-AR");
}

/** Normaliza GET /documents/{id}/payments (schema abierto). */
export function normalizePaymentsPayload(payload: unknown): {
    schedule: Record<string, unknown>[];
    payments: Record<string, unknown>[];
    allocations: Record<string, unknown>[];
} {
    if (!payload || typeof payload !== "object") {
        return { schedule: [], payments: [], allocations: [] };
    }
    const data = payload as Record<string, unknown>;
    const asRows = (value: unknown): Record<string, unknown>[] =>
        Array.isArray(value)
            ? value.filter((item): item is Record<string, unknown> => !!item && typeof item === "object")
            : [];

    return {
        schedule: asRows(data.schedule ?? data.payment_schedule),
        payments: asRows(data.payments ?? data.items),
        allocations: asRows(data.allocations ?? data.payment_allocations),
    };
}
