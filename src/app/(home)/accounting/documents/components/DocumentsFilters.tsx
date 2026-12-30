"use client";

import { useEffect, useState } from "react";
import DateBox from "devextreme-react/date-box";
import { TextBox } from "devextreme-react/text-box";
import { SelectBox } from "@repo/devextreme";
import {
    IFCodelistDocumentType,
    IFDocumentsListParams,
    IFOptionItem,
} from "@repo/api-contracts/erp";
import { codelistsService } from "@repo/erp-services/codelists.service";
import { customersService } from "@repo/erp-services/partners/customers.service";
import { useAuth } from "@/contexts/AuthContext";
import { DOCUMENT_STATUSES } from "@/app/lib/constants/document.constants";

export type TDocumentsListFilters = Pick<
    IFDocumentsListParams,
    | "status"
    | "unDocumentTypeCode"
    | "customerId"
    | "supplierId"
    | "documentNumber"
    | "dispatchCode"
    | "dateFrom"
    | "dateTo"
>;

interface DocumentsFiltersProps {
    filters: TDocumentsListFilters;
    onChange: (patch: Partial<TDocumentsListFilters>) => void;
}

const toIsoDate = (value: string | number | Date, endOfDay = false): string => {
    const date = new Date(value);
    if (endOfDay) date.setHours(23, 59, 59, 999);
    else date.setHours(0, 0, 0, 0);
    return date.toISOString().slice(0, 10);
};

export default function DocumentsFilters({ filters, onChange }: DocumentsFiltersProps) {
    const { token, currentCompany } = useAuth();
    const [documentTypes, setDocumentTypes] = useState<IFCodelistDocumentType[]>([]);
    const [customers, setCustomers] = useState<IFOptionItem[]>([]);

    useEffect(() => {
        if (!token || !currentCompany?.id) return;
        let cancelled = false;

        Promise.all([
            codelistsService.getDocumentTypes(token, currentCompany.id),
            customersService.getOptions(
                { companyId: currentCompany.id, limit: 200, active: true },
                token
            ),
        ])
            .then(([types, customersRes]) => {
                if (cancelled) return;
                setDocumentTypes(Array.isArray(types) ? types : []);
                setCustomers(customersRes.items || []);
            })
            .catch(() => {
                if (cancelled) return;
                setDocumentTypes([]);
                setCustomers([]);
            });

        return () => {
            cancelled = true;
        };
    }, [token, currentCompany?.id]);

    return (
        <div className="w-full grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-1.5">
            <SelectBox
                dataSource={[{ id: "", name: "Todos los estados" }, ...DOCUMENT_STATUSES]}
                valueExpr="id"
                displayExpr="name"
                value={filters.status ?? ""}
                onValueChanged={(e) => {
                    if (!e.event) return;
                    onChange({ status: e.value || undefined });
                }}
                placeholder="Estado"
                searchEnabled={false}
                height={32}
            />
            <SelectBox
                dataSource={documentTypes}
                valueExpr="code"
                displayExpr="name"
                value={filters.unDocumentTypeCode ?? null}
                onValueChanged={(e) => {
                    if (!e.event) return;
                    onChange({
                        unDocumentTypeCode:
                            e.value === null || e.value === undefined
                                ? undefined
                                : Number(e.value),
                    });
                }}
                placeholder="Tipo"
                searchEnabled
                showClearButton
                height={32}
            />
            <SelectBox
                dataSource={customers}
                valueExpr="id"
                displayExpr="label"
                value={filters.customerId ?? null}
                onValueChanged={(e) => {
                    if (!e.event) return;
                    onChange({ customerId: e.value || undefined });
                }}
                placeholder="Cliente"
                searchEnabled
                showClearButton
                height={32}
            />
            <TextBox
                value={filters.supplierId ?? ""}
                onValueChanged={(e) => {
                    if (!e.event) return;
                    onChange({
                        supplierId: String(e.value ?? "").trim() || undefined,
                    });
                }}
                placeholder="ID proveedor"
                showClearButton
                stylingMode="filled"
                height={32}
                className="!rounded-dx"
            />
            <TextBox
                value={filters.documentNumber ?? ""}
                onValueChanged={(e) => {
                    if (!e.event) return;
                    onChange({
                        documentNumber: String(e.value ?? "").trim() || undefined,
                    });
                }}
                placeholder="N° documento"
                showClearButton
                stylingMode="filled"
                height={32}
                className="!rounded-dx"
            />
            <TextBox
                value={filters.dispatchCode ?? ""}
                onValueChanged={(e) => {
                    if (!e.event) return;
                    onChange({
                        dispatchCode: String(e.value ?? "").trim() || undefined,
                    });
                }}
                placeholder="Despacho"
                showClearButton
                stylingMode="filled"
                height={32}
                className="!rounded-dx"
            />
            <DateBox
                type="date"
                value={filters.dateFrom ?? null}
                onValueChanged={(e) =>
                    onChange({ dateFrom: e.value ? toIsoDate(e.value) : undefined })
                }
                placeholder="Desde"
                displayFormat="dd/MM/yyyy"
                showClearButton
                stylingMode="filled"
                height={32}
                className="!rounded-dx"
            />
            <DateBox
                type="date"
                value={filters.dateTo ?? null}
                onValueChanged={(e) =>
                    onChange({ dateTo: e.value ? toIsoDate(e.value, true) : undefined })
                }
                placeholder="Hasta"
                displayFormat="dd/MM/yyyy"
                showClearButton
                stylingMode="filled"
                height={32}
                className="!rounded-dx"
            />
        </div>
    );
}
