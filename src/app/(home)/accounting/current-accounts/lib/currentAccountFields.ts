import { ApiError } from "@repo/erp-api-client";

export function asString(value: unknown, fallback = "-"): string {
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

/** Lee currentAccountId aunque el tipo FE todavía no lo declare en el GET. */
export function resolveCurrentAccountId(partner: unknown): string | null {
    const row = asRecord(partner);
    if (!row) return null;
    const nested = asRecord(row.customer) || asRecord(row.supplier) || asRecord(row.provider);
    const id =
        pickField(row, "currentAccountId", "current_account_id") ??
        (nested
            ? pickField(nested, "currentAccountId", "current_account_id")
            : null);
    return id != null ? String(id) : null;
}

export function formatMoney(value: unknown, currency = "ARS"): string {
    const n = asNumber(value);
    if (n == null) return "-";
    try {
        return new Intl.NumberFormat("es-AR", {
            style: "currency",
            currency,
        }).format(n);
    } catch {
        return String(n);
    }
}

export function formatDate(value: unknown): string {
    if (value == null || value === "") return "-";
    const d = new Date(String(value));
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleDateString("es-AR");
}

export function toIsoDate(value: Date | null | undefined): string | null {
    if (!value) return null;
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, "0");
    const d = String(value.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}

export function mapError(error: unknown, fallback: string): string {
    if (error instanceof ApiError && error.message) return error.message;
    if (error instanceof Error && error.message) return error.message;
    return fallback;
}
