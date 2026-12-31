"use client";

import { useCallback, useEffect, useState } from "react";
import { NumberBox } from "devextreme-react/number-box";
import { TextArea } from "devextreme-react/text-area";
import { Button, SelectBox } from "@repo/devextreme";
import { GenericSectionCard } from "@repo/custom-components";
import notify from "devextreme/ui/notify";
import { useAuth } from "@/contexts/AuthContext";
import { IFWithholdingTax } from "@repo/api-contracts/erp";
import { withholdingsService } from "@repo/erp-services/accountant/withholdings.service";
import { collectionWithholdingsService } from "@repo/erp-services/accountant/collectionWithholdings.service";
import { mapError, rateSourceLabel, summarizeUnknownResult } from "../lib/withholdingFields";

/** Cálculo previo de retención en cobros. */
export default function CollectionWithholdingPreviewPanel() {
    const { token, currentCompany } = useAuth();
    const [taxes, setTaxes] = useState<IFWithholdingTax[]>([]);
    const [withholdingTaxId, setWithholdingTaxId] = useState("");
    const [base, setBase] = useState<number | null>(null);
    const [amount, setAmount] = useState<number | null>(null);
    const [loading, setLoading] = useState(false);
    const [resultText, setResultText] = useState<string | null>(null);

    useEffect(() => {
        if (!token || !currentCompany?.id) return;
        withholdingsService
            .getTaxes({ includeInactive: false }, token, currentCompany.id)
            .then((res) => setTaxes((res.items || []).filter((t) => t.active)))
            .catch(() => setTaxes([]));
    }, [token, currentCompany?.id]);

    const selectedTax = taxes.find((t) => t.id === withholdingTaxId) ?? null;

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
        if (base == null || Number.isNaN(base)) {
            notify("Indicá la base", "warning", 2500);
            return;
        }

        setLoading(true);
        setResultText(null);
        try {
            const result = await collectionWithholdingsService.preview(
                {
                    withholdingTaxId,
                    base,
                    amount: amount ?? null,
                },
                token,
                currentCompany.id
            );
            setResultText(summarizeUnknownResult(result));
            notify("Cálculo listo", "success", 2000);
        } catch (error) {
            notify(mapError(error, "No se pudo calcular la retención de cobro"), "error", 4000);
        } finally {
            setLoading(false);
        }
    }, [token, currentCompany?.id, withholdingTaxId, base, amount]);

    return (
        <GenericSectionCard
            variant="subtle"
            title="Cálculo cobro"
            subtitle="Estimá la retención de cobro antes de armar el lote."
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
                                setResultText(null);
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
                                Fuente: {rateSourceLabel(selectedTax.rateSource)}
                                {selectedTax.amount
                                    ? ` · Valor regla: ${selectedTax.amount}`
                                    : ""}
                            </span>
                        )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        <div className="flex flex-col gap-1">
                            <label className="text-xs text-main/60">Base *</label>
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
                            <label className="text-xs text-main/60">Monto (opcional)</label>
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
                    </div>

                    {resultText != null && (
                        <div className="flex flex-col gap-1">
                            <label className="text-xs text-main/60">Resultado</label>
                            <TextArea
                                value={resultText}
                                readOnly
                                height={220}
                                stylingMode="filled"
                            />
                        </div>
                    )}
                </div>
        </GenericSectionCard>
    );
}
