"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { NumberBox } from "devextreme-react/number-box";
import { DateBox } from "devextreme-react/date-box";
import { TextBox } from "devextreme-react/text-box";
import { Button, SelectBox } from "@repo/devextreme";
import { GenericSectionCard } from "@repo/custom-components";
import CustomStore from "devextreme/data/custom_store";
import notify from "devextreme/ui/notify";
import { useAuth } from "@/contexts/AuthContext";
import { IFWithholdingTax } from "@repo/api-contracts/erp";
import { withholdingsService } from "@repo/erp-services/accountant/withholdings.service";
import { providerService } from "@repo/erp-services/location_services/provider.service";
import {
    amountTypeLabel,
    mapError,
    rateSourceLabel,
    toIsoDate,
} from "../lib/withholdingFields";

/** Cálculo previo de retención (POST /withholdings/preview). */
export default function WithholdingPreviewPanel() {
    const { token, currentCompany } = useAuth();
    const [taxes, setTaxes] = useState<IFWithholdingTax[]>([]);
    const [withholdingTaxId, setWithholdingTaxId] = useState("");
    const [amount, setAmount] = useState<number | null>(null);
    const [base, setBase] = useState<number | null>(null);
    const [supplierId, setSupplierId] = useState<string | null>(null);
    const [taxId, setTaxId] = useState("");
    const [asOf, setAsOf] = useState<Date | null>(null);
    const [loading, setLoading] = useState(false);
    const [resultAmount, setResultAmount] = useState<string | null>(null);

    useEffect(() => {
        if (!token || !currentCompany?.id) return;
        withholdingsService
            .getTaxes({ includeInactive: false }, token, currentCompany.id)
            .then((res) => setTaxes((res.items || []).filter((t) => t.active)))
            .catch(() => setTaxes([]));
    }, [token, currentCompany?.id]);

    const selectedTax = useMemo(
        () => taxes.find((t) => t.id === withholdingTaxId) ?? null,
        [taxes, withholdingTaxId]
    );

    const suppliersStore = useMemo(
        () =>
            new CustomStore({
                key: "id",
                load: async (opts: any) => {
                    if (!token || !currentCompany?.id) return { data: [], totalCount: 0 };
                    const res = await providerService.getOptions(
                        {
                            q: opts.searchValue,
                            limit: 50,
                            offset: opts.skip || 0,
                            companyId: currentCompany.id,
                        },
                        token
                    );
                    return { data: res.items, totalCount: res.metadata.totalItems };
                },
                byKey: async (key: string) => ({ id: key, label: key }),
            }),
        [token, currentCompany?.id]
    );

    const taxLabel = (item: IFWithholdingTax) =>
        item
            ? `${item.code} · ${item.name}${item.authorityCode ? ` (${item.authorityCode})` : ""}`
            : "";

    const handlePreview = useCallback(async () => {
        if (!token || !currentCompany?.id) return;
        if (!withholdingTaxId) {
            notify("Seleccioná una regla de retención", "warning", 2500);
            return;
        }
        if (selectedTax?.rateSource === "registry" && !supplierId && !taxId.trim()) {
            notify(
                "Para fuente padrón indicá proveedor o CUIT/tax id",
                "warning",
                3000
            );
            return;
        }

        setLoading(true);
        setResultAmount(null);
        try {
            const result = await withholdingsService.preview(
                {
                    companyId: currentCompany.id,
                    withholdingTaxId,
                    amount: amount ?? null,
                    base: base ?? null,
                    supplierId: supplierId || null,
                    taxId: taxId.trim() || null,
                    asOf: toIsoDate(asOf),
                },
                token
            );
            setResultAmount(result.amount);
            notify("Cálculo listo", "success", 2000);
        } catch (error) {
            notify(mapError(error, "No se pudo calcular la retención"), "error", 4000);
        } finally {
            setLoading(false);
        }
    }, [
        token,
        currentCompany?.id,
        withholdingTaxId,
        amount,
        base,
        supplierId,
        taxId,
        asOf,
        selectedTax?.rateSource,
    ]);

    return (
        <GenericSectionCard
            variant="subtle"
            title="Cálculo previo"
            subtitle="Estimá la retención antes de emitir el certificado."
            className="w-full shrink-0"
        >
                <div className="flex flex-col gap-2">
                    <div className="flex flex-col gap-1">
                        <label className="text-xs text-main/60">Regla de retención *</label>
                        <SelectBox
                            dataSource={taxes}
                            valueExpr="id"
                            displayExpr={taxLabel}
                            searchExpr={["code", "name", "authorityCode"]}
                            value={withholdingTaxId || null}
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setWithholdingTaxId(String(e.value || ""));
                                setResultAmount(null);
                            }}
                            searchEnabled
                            stylingMode="filled"
                            disabled={!taxes.length || loading}
                            dropDownOptions={{
                                wrapperAttr: { class: "popup-menu-container" },
                            }}
                        />
                        {selectedTax && (
                            <span className="text-xs text-main/50">
                                Fuente: {rateSourceLabel(selectedTax.rateSource)} · Tipo:{" "}
                                {amountTypeLabel(selectedTax.amountType)}
                                {selectedTax.amount
                                    ? ` · Valor regla: ${selectedTax.amount}`
                                    : ""}
                            </span>
                        )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        <div className="flex flex-col gap-1">
                            <label className="text-xs text-main/60">Monto</label>
                            <NumberBox
                                value={amount ?? undefined}
                                onValueChanged={(e) =>
                                    setAmount(
                                        e.value == null || e.value === ""
                                            ? null
                                            : Number(e.value)
                                    )
                                }
                                stylingMode="filled"
                                min={0}
                                disabled={loading}
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <label className="text-xs text-main/60">Base imponible</label>
                            <NumberBox
                                value={base ?? undefined}
                                onValueChanged={(e) =>
                                    setBase(
                                        e.value == null || e.value === ""
                                            ? null
                                            : Number(e.value)
                                    )
                                }
                                stylingMode="filled"
                                min={0}
                                disabled={loading}
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <label className="text-xs text-main/60">Proveedor</label>
                            <SelectBox
                                dataSource={suppliersStore}
                                valueExpr="id"
                                displayExpr="label"
                                value={supplierId}
                                onValueChanged={(e) => {
                                    if (!e.event) return;
                                    setSupplierId(e.value ? String(e.value) : null);
                                }}
                                searchEnabled
                                showClearButton
                                stylingMode="filled"
                                disabled={loading}
                                dropDownOptions={{
                                    wrapperAttr: { class: "popup-menu-container" },
                                }}
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <label className="text-xs text-main/60">CUIT / tax id</label>
                            <TextBox
                                value={taxId}
                                onValueChanged={(e) => setTaxId(String(e.value ?? ""))}
                                stylingMode="filled"
                                disabled={loading}
                                placeholder="Lookup en padrón"
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <label className="text-xs text-main/60">Vigencia</label>
                            <DateBox
                                value={asOf ?? undefined}
                                onValueChanged={(e) =>
                                    setAsOf(e.value ? new Date(e.value as Date) : null)
                                }
                                stylingMode="filled"
                                type="date"
                                displayFormat="dd/MM/yyyy"
                                disabled={loading}
                                showClearButton
                            />
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                        <Button
                            text={loading ? "Calculando…" : "Calcular"}
                            type="default"
                            stylingMode="contained"
                            disabled={loading || !withholdingTaxId}
                            onClick={() => void handlePreview()}
                            className="!bg-focus-300 !text-variant !rounded-dx"
                        />
                        {resultAmount != null && (
                            <span className="text-sm text-main">
                                <span className="text-main/60">Retención estimada: </span>
                                <span className="font-semibold">{resultAmount}</span>
                            </span>
                        )}
                    </div>
                </div>
        </GenericSectionCard>
    );
}
