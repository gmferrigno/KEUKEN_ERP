"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { NumberBox } from "devextreme-react/number-box";
import { DateBox } from "devextreme-react/date-box";
import { TextBox } from "devextreme-react/text-box";
import { TextArea } from "devextreme-react/text-area";
import TagBox from "devextreme-react/tag-box";
import { Button, SelectBox } from "@repo/devextreme";
import CustomStore from "devextreme/data/custom_store";
import notify from "devextreme/ui/notify";
import { useAuth } from "@/contexts/AuthContext";
import { IFTax } from "@repo/api-contracts/erp";
import { perceptionsService } from "@repo/erp-services/accountant/perceptions.service";
import { taxesService } from "@repo/erp-services/accountant/taxes.service";
import { customersService } from "@repo/erp-services/partners/customers.service";
import { mapError, summarizeUnknownResult, toIsoDate } from "../lib/perceptionFields";

/** Cálculo previo de percepciones footer (POST /perceptions/preview). */
export default function PerceptionPreviewPanel() {
    const { token, currentCompany } = useAuth();
    const [footerTaxes, setFooterTaxes] = useState<IFTax[]>([]);
    const [footerTaxIds, setFooterTaxIds] = useState<string[]>([]);
    const [net, setNet] = useState<number | null>(null);
    const [lineTaxTotal, setLineTaxTotal] = useState<number | null>(0);
    const [customerId, setCustomerId] = useState<string | null>(null);
    const [taxId, setTaxId] = useState("");
    const [asOf, setAsOf] = useState<Date | null>(null);
    const [loading, setLoading] = useState(false);
    const [resultText, setResultText] = useState<string | null>(null);

    useEffect(() => {
        if (!token || !currentCompany?.id) return;
        taxesService
            .getAll(token, currentCompany.id)
            .then((res) =>
                setFooterTaxes((res.items || []).filter((t) => t.taxScope === "footer" && t.active))
            )
            .catch(() => setFooterTaxes([]));
    }, [token, currentCompany?.id]);

    const customersStore = useMemo(
        () =>
            new CustomStore({
                key: "id",
                load: async (opts: any) => {
                    if (!token || !currentCompany?.id) return { data: [], totalCount: 0 };
                    const res = await customersService.getOptions(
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

    const taxLabel = (item: IFTax) =>
        item ? `${item.name}${item.amountType ? ` (${item.amountType})` : ""}` : "";

    const handlePreview = useCallback(async () => {
        if (!token || !currentCompany?.id) return;
        if (!footerTaxIds.length) {
            notify("Seleccioná al menos un impuesto de pie", "warning", 2500);
            return;
        }
        if (net == null || Number.isNaN(net)) {
            notify("Indicá el neto", "warning", 2500);
            return;
        }

        setLoading(true);
        setResultText(null);
        try {
            const result = await perceptionsService.preview(
                {
                    footerTaxIds,
                    net,
                    lineTaxTotal: lineTaxTotal ?? 0,
                    customerId,
                    taxId: taxId.trim() || null,
                    asOf: toIsoDate(asOf),
                },
                token,
                currentCompany.id
            );
            setResultText(summarizeUnknownResult(result));
            notify("Cálculo listo", "success", 2000);
        } catch (error) {
            notify(mapError(error, "No se pudo calcular la percepción"), "error", 4000);
        } finally {
            setLoading(false);
        }
    }, [
        token,
        currentCompany?.id,
        footerTaxIds,
        net,
        lineTaxTotal,
        customerId,
        taxId,
        asOf,
    ]);

    return (
        <div className="flex flex-col w-full h-full min-h-0 gap-2 p-1 overflow-y-auto">
            <div className="flex flex-col gap-2 max-w-3xl">
                <div className="flex flex-col gap-1">
                    <label className="text-xs text-main/60">Impuestos de pie *</label>
                    <TagBox
                        dataSource={footerTaxes}
                        valueExpr="id"
                        displayExpr={taxLabel}
                        value={footerTaxIds}
                        onValueChanged={(e) => {
                            if (!e.event) return;
                            setFooterTaxIds(
                                Array.isArray(e.value)
                                    ? e.value.map((v: string) => String(v))
                                    : []
                            );
                            setResultText(null);
                        }}
                        searchEnabled
                        showSelectionControls
                        applyValueMode="useButtons"
                        stylingMode="filled"
                        disabled={loading || !footerTaxes.length}
                        dropDownOptions={{
                            wrapperAttr: { class: "popup-menu-container" },
                        }}
                    />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <div className="flex flex-col gap-1">
                        <label className="text-xs text-main/60">Neto *</label>
                        <NumberBox
                            value={net ?? undefined}
                            onValueChanged={(e) =>
                                setNet(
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
                        <label className="text-xs text-main/60">Total impuestos línea</label>
                        <NumberBox
                            value={lineTaxTotal ?? undefined}
                            onValueChanged={(e) =>
                                setLineTaxTotal(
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
                        <label className="text-xs text-main/60">Cliente</label>
                        <SelectBox
                            dataSource={customersStore}
                            valueExpr="id"
                            displayExpr="label"
                            value={customerId}
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setCustomerId(e.value ? String(e.value) : null);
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
                        disabled={loading || !footerTaxIds.length}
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
        </div>
    );
}
