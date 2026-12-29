"use client";

import { useMemo, useState } from "react";
import notify from "devextreme/ui/notify";
import { CheckBox, NumberBox } from "devextreme-react";
import { Button } from "@repo/devextreme";
import { useAuth } from "@/contexts/AuthContext";
import { issuanceConfigService } from "@repo/erp-services/issuance/issuanceConfig.service";
import { IFAdviseFacturasResponse } from "@repo/api-contracts/erp";
import { ApiError } from "@repo/erp-api-client";

interface Props {
    saleOrderId: string;
}

const mapAdviseError = (error: unknown) => {
    if (error instanceof ApiError) {
        switch (error.code) {
            case "AMOUNT_EXCEEDS_FISCAL_LIMIT":
                return "El monto supera el tope fiscal";
            case "IDENTITY_REQUIRED":
                return "Se requiere identidad fiscal del cliente";
            case "MISSING_CURRENCY_RATE":
                return "Falta cotización de moneda";
            case "MIXED_ADDRESS":
                return "Direcciones mixtas en el lote";
            case "REMITO_NOT_EMITTED":
                return "Hay remitos sin emitir";
            case "INVALID_MAX_TOTAL_OVERRIDE":
                return "Override de tope inválido";
            default:
                return error.message || "Error en advise de facturas";
        }
    }
    if (error instanceof Error) return error.message;
    return "Error en advise de facturas";
};

const ON_EXCEED_LABELS: Record<string, string> = {
    block: "Bloquear",
    split: "Partir",
    warn: "Advertir",
};

export type AdviseSessionState = {
    response: IFAdviseFacturasResponse;
    maxTotalOverride?: number;
    forceAmountLimitBypass?: boolean;
};

export default function AdviseFacturasPanel({ saleOrderId }: Props) {
    const { token, currentCompany, isSuperAdmin, effectiveScopes } = useAuth();
    const [loading, setLoading] = useState(false);
    const [maxTotalOverride, setMaxTotalOverride] = useState<number | undefined>();
    const [forceBypass, setForceBypass] = useState(false);
    const [invoiceBeforeDelivery, setInvoiceBeforeDelivery] = useState(false);
    const [result, setResult] = useState<AdviseSessionState | null>(null);

    const canBypass = useMemo(() => {
        if (isSuperAdmin) return true;
        const scopes = effectiveScopes || [];
        return (
            scopes.includes("documents:amount_limit:bypass") ||
            scopes.includes("*:*:*")
        );
    }, [isSuperAdmin, effectiveScopes]);

    const runAdvise = async () => {
        if (!token || !currentCompany?.id || !saleOrderId) return;
        setLoading(true);
        try {
            const response = await issuanceConfigService.adviseFacturas(
                {
                    companyId: currentCompany.id,
                    saleOrderIds: [saleOrderId],
                    maxTotalOverride: maxTotalOverride && maxTotalOverride > 0 ? maxTotalOverride : undefined,
                    forceAmountLimitBypass: forceBypass || undefined,
                    invoiceBeforeDelivery: invoiceBeforeDelivery || undefined,
                },
                token
            );
            setResult({
                response,
                maxTotalOverride:
                    maxTotalOverride && maxTotalOverride > 0 ? maxTotalOverride : undefined,
                forceAmountLimitBypass: forceBypass || undefined,
            });
            const onExceed = response.amountRule?.onExceed;
            if (onExceed === "block") {
                notify(
                    "El tope bloquea la emisión. Usá bypass solo si tenés permiso.",
                    "warning",
                    4500
                );
            } else if (onExceed === "split") {
                notify(
                    `${response.proposals.length} propuesta(s) de partición`,
                    "success",
                    3000
                );
            } else {
                notify("Advise OK", "success", 2000);
            }
        } catch (error) {
            setResult(null);
            notify(mapAdviseError(error), "error", 4500);
        } finally {
            setLoading(false);
        }
    };

    const onExceed = result?.response.amountRule?.onExceed;

    return (
        <div className="w-full rounded-dx border border-main/10 bg-primary-500 px-3 py-2.5 flex flex-col gap-2">
            <div className="flex flex-wrap items-end gap-x-3 gap-y-2 text-sm">
                <div className="min-w-0 mr-auto self-center">
                    <h3 className="text-sm font-semibold text-main leading-tight">
                        Asesor de facturación
                    </h3>
                    <p className="text-[11px] text-main/60 leading-snug">
                        Propone cómo partir FAC si se supera el tope. No emite el documento todavía.
                    </p>
                </div>
                <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
                    <div className="flex flex-col gap-0.5">
                        <span className="text-[11px] text-main/60">Opciones</span>
                        <div className="flex items-center gap-3 h-[30px] text-main/80">
                            <CheckBox
                                text="Antes de entrega"
                                value={invoiceBeforeDelivery}
                                onValueChanged={(e) =>
                                    setInvoiceBeforeDelivery(Boolean(e.value))
                                }
                            />
                            {canBypass && (
                                <CheckBox
                                    text="Bypass de tope"
                                    value={forceBypass}
                                    onValueChanged={(e) => setForceBypass(Boolean(e.value))}
                                />
                            )}
                        </div>
                    </div>
                    <div className="flex flex-col gap-0.5">
                        <span className="text-[11px] text-main/60">Tope máximo personalizado</span>
                        <NumberBox
                            value={maxTotalOverride}
                            onValueChanged={(e) =>
                                setMaxTotalOverride(
                                    e.value == null || e.value === ""
                                        ? undefined
                                        : Number(e.value)
                                )
                            }
                            min={0}
                            showClearButton
                            width={160}
                            height={30}
                            stylingMode="filled"
                            placeholder="Usar tope por defecto"
                            elementAttr={{ class: "rounded-dx" }}
                        />
                    </div>
                </div>
                <Button
                    text={loading ? "Consultando…" : "Asesorar facturación"}
                    type="default"
                    disabled={loading}
                    onClick={runAdvise}
                    height={30}
                />
            </div>

            {result && (
                <div className="text-sm border-t border-main/10 pt-2 flex flex-col gap-1.5">
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-x-3 gap-y-1.5">
                        <div>
                            <span className="text-[11px] text-main/60">Tope</span>
                            <div className="font-medium text-sm">
                                {result.response.amountRule?.maxTotal ?? "Sin dato"}
                            </div>
                        </div>
                        <div>
                            <span className="text-[11px] text-main/60">Fuente</span>
                            <div className="font-medium text-sm">
                                {result.response.amountRule?.maxTotalSource ?? "Sin dato"}
                            </div>
                        </div>
                        <div>
                            <span className="text-[11px] text-main/60">Al exceder</span>
                            <div className="font-medium text-sm">
                                {onExceed
                                    ? ON_EXCEED_LABELS[onExceed] ?? onExceed
                                    : "Sin dato"}
                            </div>
                        </div>
                        <div>
                            <span className="text-[11px] text-main/60">Propuestas</span>
                            <div className="font-medium text-sm">
                                {result.response.proposals.length}
                            </div>
                        </div>
                    </div>
                    {result.response.proposals.length > 0 && (
                        <div className="max-h-36 overflow-auto rounded-dx border border-main/10 p-2 text-xs font-mono whitespace-pre-wrap">
                            {JSON.stringify(result.response.proposals, null, 2)}
                        </div>
                    )}
                    <p className="text-[11px] text-main/50">
                        Overrides de esta sesión listos para reenviar al emitir FAC:{" "}
                        {JSON.stringify({
                            maxTotalOverride: result.maxTotalOverride,
                            forceAmountLimitBypass: result.forceAmountLimitBypass,
                        })}
                    </p>
                </div>
            )}
        </div>
    );
}
