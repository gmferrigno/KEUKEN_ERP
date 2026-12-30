import { ApiError } from "@repo/erp-api-client";

export const RATE_SOURCE_OPTIONS = [
    { id: "manual", name: "Manual" },
    { id: "registry", name: "Padrón" },
    { id: "schedule", name: "Cronograma" },
];

export const AMOUNT_TYPE_OPTIONS = [
    { id: "percent", name: "Porcentaje" },
    { id: "fixed", name: "Fijo" },
];

export const BASE_KIND_OPTIONS = [{ id: "manual", name: "Manual" }];

export const REGISTRY_FORMAT_OPTIONS = [
    { id: "generic_json", name: "JSON genérico" },
    { id: "arba_csv", name: "ARBA CSV" },
    { id: "agip_csv", name: "AGIP CSV" },
];

export const FILING_ADAPTER_OPTIONS = [
    { id: "generic_export", name: "Export genérico" },
    { id: "arba", name: "ARBA" },
    { id: "agip", name: "AGIP" },
    { id: "arca_sire", name: "ARCA SIRE" },
];

export const rateSourceLabel = (value: string | null | undefined) =>
    RATE_SOURCE_OPTIONS.find((o) => o.id === value)?.name ?? value ?? "—";

export const amountTypeLabel = (value: string | null | undefined) =>
    AMOUNT_TYPE_OPTIONS.find((o) => o.id === value)?.name ?? value ?? "—";

export const filingAdapterLabel = (value: string | null | undefined) =>
    FILING_ADAPTER_OPTIONS.find((o) => o.id === value)?.name ?? value ?? "—";

export const isFilingConfirmable = (state: string | null | undefined) => {
    const s = (state || "").toLowerCase();
    return s !== "confirmed" && s !== "filed";
};

export const isRemittanceAuthorizable = (state: string | null | undefined) => {
    const s = (state || "").toLowerCase();
    return s === "draft" || s === "";
};

export const toIsoDate = (value: Date | string | null | undefined): string | null => {
    if (!value) return null;
    if (typeof value === "string") return value.slice(0, 10);
    return value.toISOString().slice(0, 10);
};

export const mapError = (error: unknown, fallback: string) => {
    if (error instanceof ApiError && error.message) return error.message;
    if (error instanceof Error && error.message) return error.message;
    return fallback;
};

export const summarizeUnknownResult = (raw: unknown): string => {
    if (raw == null) return "Sin detalle";
    if (typeof raw === "string") return raw;
    try {
        return JSON.stringify(raw, null, 2);
    } catch {
        return String(raw);
    }
};

const asRecord = (value: unknown): Record<string, unknown> | null => {
    if (value && typeof value === "object" && !Array.isArray(value)) {
        return value as Record<string, unknown>;
    }
    return null;
};

const pick = (row: Record<string, unknown>, ...keys: string[]) => {
    for (const key of keys) {
        if (row[key] != null && row[key] !== "") return row[key];
    }
    return null;
};

const asStr = (value: unknown): string | null =>
    value == null || value === "" ? null : String(value);

export type CollectionFilingRow = {
    id: string;
    authorityId: string;
    authorityCode: string | null;
    adapterKey: string | null;
    dateFrom: string | null;
    dateTo: string | null;
    state: string | null;
    certificateCount: number | null;
    contentText: string | null;
    contentContentType: string | null;
    confirmedAt: string | null;
    createdAt: string | null;
    raw: Record<string, unknown>;
};

export type CollectionRemittanceRow = {
    id: string;
    authorityId: string;
    authorityCode: string | null;
    paymentMethodId: string | null;
    amount: string | null;
    state: string | null;
    remittanceDate: string | null;
    reference: string | null;
    accountMoveId: string | null;
    certificateIds: string[];
    authorizedAt: string | null;
    createdAt: string | null;
    raw: Record<string, unknown>;
};

export const normalizeUnknownList = <T>(
    raw: unknown,
    mapItem: (item: unknown) => T | null
): { items: T[]; total: number } => {
    const root = asRecord(raw);
    const itemsRaw = Array.isArray(raw)
        ? raw
        : Array.isArray(root?.items)
          ? (root!.items as unknown[])
          : [];
    const total =
        typeof root?.total === "number"
            ? root.total
            : typeof root?.total_items === "number"
              ? (root.total_items as number)
              : itemsRaw.length;
    const items = itemsRaw.map(mapItem).filter((x): x is T => Boolean(x));
    return { items, total };
};

export const normalizeCollectionFiling = (raw: unknown): CollectionFilingRow | null => {
    const row = asRecord(raw);
    if (!row) return null;
    const id = asStr(pick(row, "id"));
    if (!id) return null;
    const countRaw = pick(row, "certificate_count", "certificateCount");
    return {
        id,
        authorityId: asStr(pick(row, "authority_id", "authorityId")) || "",
        authorityCode: asStr(pick(row, "authority_code", "authorityCode")),
        adapterKey: asStr(pick(row, "adapter_key", "adapterKey")),
        dateFrom: asStr(pick(row, "date_from", "dateFrom")),
        dateTo: asStr(pick(row, "date_to", "dateTo")),
        state: asStr(pick(row, "state")),
        certificateCount:
            typeof countRaw === "number" ? countRaw : countRaw != null ? Number(countRaw) : null,
        contentText: asStr(pick(row, "content_text", "contentText")),
        contentContentType: asStr(
            pick(row, "content_content_type", "contentContentType")
        ),
        confirmedAt: asStr(pick(row, "confirmed_at", "confirmedAt")),
        createdAt: asStr(pick(row, "created_at", "createdAt")),
        raw: row,
    };
};

export const normalizeCollectionRemittance = (
    raw: unknown
): CollectionRemittanceRow | null => {
    const row = asRecord(raw);
    if (!row) return null;
    const id = asStr(pick(row, "id"));
    if (!id) return null;
    const certs = pick(row, "certificate_ids", "certificateIds");
    return {
        id,
        authorityId: asStr(pick(row, "authority_id", "authorityId")) || "",
        authorityCode: asStr(pick(row, "authority_code", "authorityCode")),
        paymentMethodId: asStr(pick(row, "payment_method_id", "paymentMethodId")),
        amount: asStr(pick(row, "amount")),
        state: asStr(pick(row, "state")),
        remittanceDate: asStr(pick(row, "remittance_date", "remittanceDate")),
        reference: asStr(pick(row, "reference")),
        accountMoveId: asStr(pick(row, "account_move_id", "accountMoveId")),
        certificateIds: Array.isArray(certs) ? certs.map((c) => String(c)) : [],
        authorizedAt: asStr(pick(row, "authorized_at", "authorizedAt")),
        createdAt: asStr(pick(row, "created_at", "createdAt")),
        raw: row,
    };
};
