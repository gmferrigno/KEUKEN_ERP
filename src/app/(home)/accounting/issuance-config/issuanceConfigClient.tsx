"use client";

import { useCallback, useEffect, useState } from "react";
import { NumberBox } from "devextreme-react/number-box";
import { TextArea } from "devextreme-react/text-area";
import { TextBox } from "devextreme-react/text-box";
import notify from "devextreme/ui/notify";
import { GenericSectionCard } from "@repo/custom-components";
import { Button, SelectBox } from "@repo/devextreme";
import { useAuth } from "@/contexts/AuthContext";
import { issuanceConfigService } from "@repo/erp-services/issuance/issuanceConfig.service";
import {
    IFInvoiceAmountRule,
    IFIssuanceConfig,
    TFIssuanceCircuit,
} from "@repo/api-contracts/erp";
import { ApiError } from "@repo/erp-api-client";

const CIRCUITS: { value: TFIssuanceCircuit; label: string }[] = [
    { value: "prep_remito", label: "Preparación y remito" },
    { value: "prep_direct", label: "Preparación directa" },
    { value: "direct_order", label: "Pedido directo" },
    { value: "manual", label: "Manual" },
];

const ON_EXCEED = [
    { value: "split", label: "Partir" },
    { value: "block", label: "Bloquear" },
    { value: "require_identity", label: "Requiere identidad" },
];

const REMITO_GROUP_BY = [
    { value: "BY_PREP", label: "Por preparación" },
    { value: "BY_ORDER", label: "Por pedido" },
    { value: "MANUAL", label: "Manual" },
];

const INVOICE_GROUP_BY = [
    { value: "BY_REMITO", label: "Por remito" },
    { value: "BY_ORDER", label: "Por pedido" },
    { value: "MANUAL", label: "Manual" },
];

const REMITO_TRIGGER = [
    { value: "MANUAL", label: "Manual" },
    { value: "PREP_DONE", label: "Preparación lista" },
    { value: "ROUTE_CLOSE", label: "Cierre de ruta" },
];

const INVOICE_TRIGGER = [
    { value: "MANUAL", label: "Manual" },
    { value: "RF_VALIDATED", label: "Remito validado" },
    { value: "ROUTE_CLOSE", label: "Cierre de ruta" },
    { value: "ORDER_COVERED", label: "Pedido cubierto" },
    { value: "PERIOD_END", label: "Fin de período" },
];

const DELIVERY_MEDIUM = [
    { value: "EMAIL", label: "Correo" },
    { value: "PAPER", label: "Papel" },
];

const mapError = (error: unknown, fallback: string) =>
    error instanceof ApiError && error.message
        ? error.message
        : error instanceof Error && error.message
          ? error.message
          : fallback;

const Field = ({
    label,
    children,
    className = "",
}: {
    label: string;
    children: React.ReactNode;
    className?: string;
}) => (
    <div className={`flex flex-col gap-0.5 ${className}`.trim()}>
        <label className="text-[11px] text-main/60 leading-tight">{label}</label>
        {children}
    </div>
);

const IssuanceConfigClient = () => {
    const { token, currentCompany } = useAuth();
    const [loading, setLoading] = useState(false);
    const [scope, setScope] = useState({
        customerId: "",
        customerAddressId: "",
    });
    const [config, setConfig] = useState<Partial<IFIssuanceConfig>>({
        circuit: "prep_remito",
    });
    const [rules, setRules] = useState<IFInvoiceAmountRule[]>([]);
    const [ruleForm, setRuleForm] = useState({
        ivaCondition: "consumidor_final",
        maxTotal: 0,
        onExceed: "split" as "split" | "block" | "require_identity",
        priority: 100,
        notes: "",
    });

    const loadResolve = useCallback(async () => {
        if (!token || !currentCompany?.id) return;
        setLoading(true);
        try {
            const resolved = await issuanceConfigService.resolve(
                {
                    companyId: currentCompany.id,
                    customerId: scope.customerId.trim() || undefined,
                    customerAddressId: scope.customerAddressId.trim() || undefined,
                },
                token
            );
            setConfig(resolved);
        } catch (error) {
            notify(mapError(error, "No se pudo resolver la config"), "error", 3500);
        } finally {
            setLoading(false);
        }
    }, [token, currentCompany?.id, scope.customerId, scope.customerAddressId]);

    const loadRules = useCallback(async () => {
        if (!token || !currentCompany?.id) return;
        try {
            const list = await issuanceConfigService.getAmountRules(
                currentCompany.id,
                token
            );
            setRules(list);
        } catch (error) {
            notify(
                mapError(error, "No se pudieron cargar reglas de tope"),
                "error",
                3500
            );
        }
    }, [token, currentCompany?.id]);

    useEffect(() => {
        void loadResolve();
        void loadRules();
    }, [loadResolve, loadRules]);

    const handleSaveConfig = async () => {
        if (!token || !currentCompany?.id || !config.circuit) return;
        setLoading(true);
        try {
            const res = await issuanceConfigService.upsert(
                {
                    companyId: currentCompany.id,
                    customerId: scope.customerId.trim() || null,
                    customerAddressId: scope.customerAddressId.trim() || null,
                    circuit: config.circuit,
                    remitoGroupBy: config.remitoGroupBy || undefined,
                    invoiceGroupBy: config.invoiceGroupBy || undefined,
                    remitoTrigger: config.remitoTrigger || undefined,
                    invoiceTrigger: config.invoiceTrigger || undefined,
                    deliveryMedium: config.deliveryMedium || undefined,
                    notes: config.notes ?? null,
                },
                token
            );
            setConfig(res.config);
            notify(
                "Configuración guardada. La previa del mismo alcance pasa a papelera.",
                "success",
                4500
            );
            await loadResolve();
        } catch (error) {
            notify(mapError(error, "No se pudo guardar"), "error", 4000);
        } finally {
            setLoading(false);
        }
    };

    const handleSaveRule = async () => {
        if (!token || !currentCompany?.id) return;
        if (!ruleForm.ivaCondition || !(ruleForm.maxTotal > 0)) {
            notify("Condición IVA y tope (>0) son requeridos", "warning", 3000);
            return;
        }
        try {
            await issuanceConfigService.upsertAmountRule(
                {
                    companyId: currentCompany.id,
                    ivaCondition: ruleForm.ivaCondition,
                    maxTotal: ruleForm.maxTotal,
                    onExceed: ruleForm.onExceed,
                    priority: ruleForm.priority,
                    notes: ruleForm.notes || null,
                },
                token
            );
            notify("Regla de tope guardada", "success", 2500);
            await loadRules();
        } catch (error) {
            notify(mapError(error, "No se pudo guardar la regla"), "error", 4000);
        }
    };

    const sourceHint = [config.source, config.scope].filter(Boolean).join(" · ");

    return (
        <div className="flex flex-col w-full h-full overflow-auto gap-3">
            <GenericSectionCard
                variant="subtle"
                title="Configuración de emisión"
                subtitle={sourceHint ? `Vigente: ${sourceHint}` : undefined}
                headerRight={
                    <Button
                        text="Resolver"
                        stylingMode="outlined"
                        onClick={() => void loadResolve()}
                        disabled={loading}
                    />
                }
                className="shrink-0 !border-variant/20 !p-2 !gap-1.5"
                bodyClassName="flex flex-col gap-2 !p-2 !border-variant/20"
            >
                <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-x-2 gap-y-1.5">
                    <Field label="Cliente">
                        <TextBox
                            value={scope.customerId}
                            stylingMode="filled"
                            disabled={loading}
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setScope((prev) => ({
                                    ...prev,
                                    customerId: String(e.value ?? ""),
                                }));
                            }}
                        />
                    </Field>
                    <Field label="Dirección">
                        <TextBox
                            value={scope.customerAddressId}
                            stylingMode="filled"
                            disabled={loading}
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setScope((prev) => ({
                                    ...prev,
                                    customerAddressId: String(e.value ?? ""),
                                }));
                            }}
                        />
                    </Field>
                    <Field label="Circuito">
                        <SelectBox
                            items={CIRCUITS}
                            valueExpr="value"
                            displayExpr="label"
                            value={config.circuit ?? "prep_remito"}
                            stylingMode="filled"
                            disabled={loading}
                            onValueChanged={(e) => {
                                if (!e.event || !e.value) return;
                                setConfig((prev) => ({
                                    ...prev,
                                    circuit: e.value as TFIssuanceCircuit,
                                }));
                            }}
                            width="100%"
                        />
                    </Field>
                    <Field label="Medio de entrega">
                        <SelectBox
                            items={DELIVERY_MEDIUM}
                            valueExpr="value"
                            displayExpr="label"
                            value={config.deliveryMedium ?? null}
                            stylingMode="filled"
                            showClearButton
                            disabled={loading}
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setConfig((prev) => ({
                                    ...prev,
                                    deliveryMedium: e.value || undefined,
                                }));
                            }}
                            width="100%"
                        />
                    </Field>
                    <Field label="Agrupación remito">
                        <SelectBox
                            items={REMITO_GROUP_BY}
                            valueExpr="value"
                            displayExpr="label"
                            value={config.remitoGroupBy ?? null}
                            stylingMode="filled"
                            showClearButton
                            disabled={loading}
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setConfig((prev) => ({
                                    ...prev,
                                    remitoGroupBy: e.value || undefined,
                                }));
                            }}
                            width="100%"
                        />
                    </Field>
                    <Field label="Agrupación factura">
                        <SelectBox
                            items={INVOICE_GROUP_BY}
                            valueExpr="value"
                            displayExpr="label"
                            value={config.invoiceGroupBy ?? null}
                            stylingMode="filled"
                            showClearButton
                            disabled={loading}
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setConfig((prev) => ({
                                    ...prev,
                                    invoiceGroupBy: e.value || undefined,
                                }));
                            }}
                            width="100%"
                        />
                    </Field>
                    <Field label="Disparo remito">
                        <SelectBox
                            items={REMITO_TRIGGER}
                            valueExpr="value"
                            displayExpr="label"
                            value={config.remitoTrigger ?? null}
                            stylingMode="filled"
                            showClearButton
                            disabled={loading}
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setConfig((prev) => ({
                                    ...prev,
                                    remitoTrigger: e.value || undefined,
                                }));
                            }}
                            width="100%"
                        />
                    </Field>
                    <Field label="Disparo factura">
                        <SelectBox
                            items={INVOICE_TRIGGER}
                            valueExpr="value"
                            displayExpr="label"
                            value={config.invoiceTrigger ?? null}
                            stylingMode="filled"
                            showClearButton
                            disabled={loading}
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setConfig((prev) => ({
                                    ...prev,
                                    invoiceTrigger: e.value || undefined,
                                }));
                            }}
                            width="100%"
                        />
                    </Field>
                    <Field label="Notas" className="col-span-2 md:col-span-3 xl:col-span-4">
                        <TextArea
                            value={config.notes ?? ""}
                            stylingMode="filled"
                            height={56}
                            disabled={loading}
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setConfig((prev) => ({
                                    ...prev,
                                    notes: String(e.value ?? "") || null,
                                }));
                            }}
                        />
                    </Field>
                </div>
                <div className="flex justify-end">
                    <Button
                        text={loading ? "Guardando…" : "Guardar"}
                        type="default"
                        stylingMode="contained"
                        disabled={loading}
                        onClick={() => void handleSaveConfig()}
                        className="!bg-focus-300 !text-variant"
                    />
                </div>
            </GenericSectionCard>

            <GenericSectionCard
                variant="subtle"
                title="Reglas de tope fiscal"
                subtitle="Según condición IVA del cliente"
                className="shrink-0 !border-variant/20 !p-2 !gap-1.5"
                bodyClassName="flex flex-col gap-2 !p-2 !border-variant/20"
            >
                <div className="max-h-36 overflow-auto rounded-dx border border-variant/20 bg-primary-0/40 px-2 py-1 my-1.5">
                    {rules.length === 0 ? (
                        <p className="text-xs text-main/50 m-0">Sin reglas</p>
                    ) : (
                        rules.map((r, idx) => (
                            <div
                                key={r.id || idx}
                                className="py-1 border-b border-variant/15 last:border-0 flex flex-wrap gap-x-2 gap-y-0.5 text-xs"
                            >
                                <span className="font-medium text-main">
                                    {r.ivaCondition}
                                </span>
                                <span className="text-main/55">
                                    tope {r.maxTotal} ·{" "}
                                    {ON_EXCEED.find((o) => o.value === r.onExceed)
                                        ?.label || "Partir"}{" "}
                                    · prioridad {r.priority ?? 100}
                                </span>
                            </div>
                        ))
                    )}
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-x-2 gap-y-1.5">
                    <Field label="Condición IVA">
                        <TextBox
                            value={ruleForm.ivaCondition}
                            stylingMode="filled"
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setRuleForm((prev) => ({
                                    ...prev,
                                    ivaCondition: String(e.value ?? ""),
                                }));
                            }}
                        />
                    </Field>
                    <Field label="Tope">
                        <NumberBox
                            value={ruleForm.maxTotal}
                            min={0}
                            stylingMode="filled"
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setRuleForm((prev) => ({
                                    ...prev,
                                    maxTotal: Number(e.value) || 0,
                                }));
                            }}
                            width="100%"
                        />
                    </Field>
                    <Field label="Al exceder">
                        <SelectBox
                            items={ON_EXCEED}
                            valueExpr="value"
                            displayExpr="label"
                            value={ruleForm.onExceed}
                            stylingMode="filled"
                            onValueChanged={(e) => {
                                if (!e.event || !e.value) return;
                                setRuleForm((prev) => ({
                                    ...prev,
                                    onExceed: e.value as typeof prev.onExceed,
                                }));
                            }}
                            width="100%"
                        />
                    </Field>
                    <Field label="Prioridad">
                        <NumberBox
                            value={ruleForm.priority}
                            stylingMode="filled"
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setRuleForm((prev) => ({
                                    ...prev,
                                    priority: Number(e.value) || 0,
                                }));
                            }}
                            width="100%"
                        />
                    </Field>
                    <Field label="Notas" className="col-span-2 md:col-span-4">
                        <TextBox
                            value={ruleForm.notes}
                            stylingMode="filled"
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setRuleForm((prev) => ({
                                    ...prev,
                                    notes: String(e.value ?? ""),
                                }));
                            }}
                        />
                    </Field>
                </div>
                <div className="flex justify-end">
                    <Button
                        text="Guardar regla"
                        type="default"
                        stylingMode="contained"
                        onClick={() => void handleSaveRule()}
                        className="!bg-focus-300 !text-variant"
                    />
                </div>
            </GenericSectionCard>
        </div>
    );
};

export default IssuanceConfigClient;
