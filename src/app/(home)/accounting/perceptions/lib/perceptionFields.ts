import { ApiError } from "@repo/erp-api-client";

export const PERCEPTION_SOURCE_FORMAT_OPTIONS = [
    { id: "generic_json", name: "JSON genérico" },
    { id: "arba_csv", name: "ARBA CSV" },
    { id: "agip_csv", name: "AGIP CSV" },
];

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

export type PerceptionRegistryRow = {
    id: string;
    authorityId: string;
    authorityCode: string | null;
    taxId: string;
    taxIdRaw: string | null;
    rate: string | null;
    amountType: string | null;
    validFrom: string | null;
    validTo: string | null;
    sourceFormat: string | null;
    importBatchId: string | null;
    note: string | null;
    raw: Record<string, unknown>;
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

/** Normaliza listados sin schema (snake o camel). */
export const normalizePerceptionRegistryList = (
    raw: unknown
): { items: PerceptionRegistryRow[]; total: number } => {
    const root = asRecord(raw);
    const itemsRaw = Array.isArray(raw)
        ? raw
        : Array.isArray(root?.items)
          ? root!.items
          : [];
    const total =
        typeof root?.total === "number"
            ? root.total
            : typeof root?.total_items === "number"
              ? (root.total_items as number)
              : itemsRaw.length;

    const items = itemsRaw
        .map((item) => normalizePerceptionRegistryEntry(item))
        .filter((x): x is PerceptionRegistryRow => Boolean(x));

    return { items, total };
};

export const normalizePerceptionRegistryEntry = (
    raw: unknown
): PerceptionRegistryRow | null => {
    const row = asRecord(raw);
    if (!row) return null;
    const id = asStr(pick(row, "id"));
    if (!id) return null;
    return {
        id,
        authorityId: asStr(pick(row, "authority_id", "authorityId")) || "",
        authorityCode: asStr(pick(row, "authority_code", "authorityCode")),
        taxId: asStr(pick(row, "tax_id", "taxId")) || "",
        taxIdRaw: asStr(pick(row, "tax_id_raw", "taxIdRaw")),
        rate: asStr(pick(row, "rate")),
        amountType: asStr(pick(row, "amount_type", "amountType")),
        validFrom: asStr(pick(row, "valid_from", "validFrom")),
        validTo: asStr(pick(row, "valid_to", "validTo")),
        sourceFormat: asStr(pick(row, "source_format", "sourceFormat")),
        importBatchId: asStr(pick(row, "import_batch_id", "importBatchId")),
        note: asStr(pick(row, "note")),
        raw: row,
    };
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
