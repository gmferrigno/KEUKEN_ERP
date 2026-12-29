"use client";

import { getDocumentStatusLabel } from "@/app/lib/constants/document.constants";
import {
    asString,
    formatDate,
    formatMoney,
    pickField,
} from "../lib/recordFields";

interface DocumentDetailHeaderProps {
    header: Record<string, unknown>;
    typeName?: string | null;
}

function Field({ label, value }: { label: string; value: string }) {
    return (
        <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-wider text-main/45">{label}</p>
            <p className="text-sm text-main truncate" title={value}>
                {value}
            </p>
        </div>
    );
}

export default function DocumentDetailHeader({
    header,
    typeName,
}: DocumentDetailHeaderProps) {
    const typeCode = pickField(header, "un_document_type_code", "unDocumentTypeCode");
    const typeLabel =
        typeCode != null
            ? typeName
                ? `${typeCode} · ${typeName}`
                : String(typeCode)
            : "—";
    const currency = asString(
        pickField(header, "currency_code", "currencyCode"),
        "ARS"
    );
    const status = asString(pickField(header, "status"), "");

    return (
        <div className="w-full shrink-0 rounded-dx border border-main/15 bg-primary-500/40 px-3 py-2.5 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
            <Field label="Tipo" value={typeLabel} />
            <Field
                label="Número"
                value={asString(pickField(header, "document_number", "documentNumber"))}
            />
            <Field
                label="Despacho"
                value={asString(pickField(header, "dispatch_code", "dispatchCode"))}
            />
            <Field
                label="Emisión"
                value={formatDate(pickField(header, "issue_date", "issueDate"))}
            />
            <Field label="Estado" value={getDocumentStatusLabel(status)} />
            <Field
                label="Total"
                value={formatMoney(
                    pickField(header, "total_payable", "totalPayable"),
                    currency === "—" ? "ARS" : currency
                )}
            />
            <Field
                label="Cliente"
                value={asString(pickField(header, "customer_id", "customerId"))}
            />
            <Field
                label="Proveedor"
                value={asString(pickField(header, "supplier_id", "supplierId"))}
            />
            <Field label="Moneda" value={currency} />
            <Field
                label="Pagado"
                value={
                    pickField(header, "is_paid", "isPaid") === true
                        ? "Sí"
                        : pickField(header, "is_paid", "isPaid") === false
                          ? "No"
                          : "—"
                }
            />
            <Field label="ID" value={asString(pickField(header, "id"))} />
            <Field
                label="CAE / Ref."
                value={asString(
                    pickField(
                        header,
                        "authorization_ref",
                        "authorizationRef",
                        "cae",
                        "cae_number"
                    )
                )}
            />
        </div>
    );
}
