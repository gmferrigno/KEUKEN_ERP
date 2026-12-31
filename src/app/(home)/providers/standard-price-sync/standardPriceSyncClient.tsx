"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import notify from "devextreme/ui/notify";
import { CheckBox } from "devextreme-react";
import { canDo } from "@repo/access";
import { GenericSectionCard } from "@repo/custom-components";
import { Button, SelectBox } from "@repo/devextreme";
import ProductOptionsSelect from "@repo/domain-ui/products/shared/components/ProductOptionsSelect";
import ItemOptionsSelect from "@repo/domain-ui/products/shared/components/ItemOptionsSelect";
import {
    IFStandardPriceSyncResult,
    TFStandardPriceSyncAgg,
    TFStandardPriceSyncMode,
} from "@repo/api-contracts/erp";
import { ApiError } from "@repo/erp-api-client";
import { standardPriceSyncService } from "@repo/erp-services/procurement/standardPriceSync.service";
import { useAuth } from "@/contexts/AuthContext";

const MODES: { value: TFStandardPriceSyncMode; label: string }[] = [
    { value: "manual", label: "Manual" },
    { value: "cost_list", label: "Lista de costo" },
    { value: "last_invoice", label: "Última factura" },
    { value: "last_receipt", label: "Última recepción" },
];

const AGGS: { value: TFStandardPriceSyncAgg; label: string }[] = [
    { value: "primary", label: "Proveedor principal" },
    { value: "latest", label: "Más reciente" },
    { value: "max", label: "Más alto" },
    { value: "min", label: "Más bajo" },
    { value: "qty_weighted_avg", label: "Promedio ponderado por cantidad" },
];

const COUNTERS: { key: keyof IFStandardPriceSyncResult; label: string }[] = [
    { key: "processed", label: "Procesados" },
    { key: "updated", label: "Actualizados" },
    { key: "unchanged", label: "Sin cambios" },
    { key: "skippedEmpty", label: "Sin dato" },
    { key: "skippedFx", label: "Sin FX" },
    { key: "skippedAmbiguous", label: "Ambiguos" },
];

const isIncompatible = (mode: TFStandardPriceSyncMode, agg: TFStandardPriceSyncAgg) =>
    mode === "cost_list" && agg === "qty_weighted_avg";

const errorMessage = (error: unknown, fallback: string) =>
    error instanceof ApiError && error.message
        ? error.message
        : error instanceof Error && error.message
          ? error.message
          : fallback;

const StandardPriceSyncClient = () => {
    const { token, currentCompany, permissions, isSuperAdmin } = useAuth();
    const companyId = currentCompany?.id;

    const [saved, setSaved] = useState<{
        mode: TFStandardPriceSyncMode;
        agg: TFStandardPriceSyncAgg;
    } | null>(null);
    const [mode, setMode] = useState<TFStandardPriceSyncMode>("manual");
    const [agg, setAgg] = useState<TFStandardPriceSyncAgg>("latest");
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [running, setRunning] = useState(false);

    const [dryRun, setDryRun] = useState(true);
    const [productId, setProductId] = useState("");
    const [itemId, setItemId] = useState("");
    const [result, setResult] = useState<IFStandardPriceSyncResult | null>(null);

    const canModify = useMemo(() => {
        if (isSuperAdmin) return true;
        return permissions ? canDo("modify", ["inboundReceipts"], permissions) : false;
    }, [permissions, isSuperAdmin]);

    const loadConfig = useCallback(async () => {
        if (!token || !companyId) return;
        setLoading(true);
        try {
            const cfg = await standardPriceSyncService.getConfig(companyId, token);
            setSaved({ mode: cfg.mode, agg: cfg.agg });
            setMode(cfg.mode);
            setAgg(cfg.agg);
        } catch (error) {
            notify(errorMessage(error, "No se pudo cargar la configuración"), "error", 3500);
        } finally {
            setLoading(false);
        }
    }, [token, companyId]);

    useEffect(() => {
        void loadConfig();
    }, [loadConfig]);

    const dirty = Boolean(saved && (saved.mode !== mode || saved.agg !== agg));
    const incompatible = isIncompatible(mode, agg);

    const aggItems = useMemo(
        () => AGGS.filter((a) => !isIncompatible(mode, a.value)),
        [mode]
    );

    const handleModeChange = (next: TFStandardPriceSyncMode) => {
        setMode(next);
        if (isIncompatible(next, agg)) setAgg("latest");
    };

    const handleSave = async () => {
        if (!token || !companyId || incompatible) return;
        setSaving(true);
        try {
            const cfg = await standardPriceSyncService.updateConfig(
                companyId,
                { mode, agg },
                token
            );
            setSaved({ mode: cfg.mode, agg: cfg.agg });
            setMode(cfg.mode);
            setAgg(cfg.agg);
            notify("Configuración guardada", "success", 2500);
        } catch (error) {
            notify(errorMessage(error, "No se pudo guardar la configuración"), "error", 4000);
        } finally {
            setSaving(false);
        }
    };

    const handleRun = async () => {
        if (!token || !companyId) return;
        setRunning(true);
        try {
            const res = await standardPriceSyncService.run(
                companyId,
                { itemId: itemId || null, dryRun },
                token
            );
            setResult(res);
            notify(
                res.dryRun
                    ? "Simulación finalizada"
                    : `Sincronización: ${res.updated} actualizado(s)`,
                "success",
                3500
            );
        } catch (error) {
            setResult(null);
            notify(errorMessage(error, "No se pudo ejecutar la sincronización"), "error", 4500);
        } finally {
            setRunning(false);
        }
    };

    const runBlocked = !canModify || running || dirty || saved?.mode === "manual";

    return (
        <div className="flex flex-col w-full h-full overflow-auto gap-3">
            <GenericSectionCard variant="subtle" className="shrink-0">
                <div className="flex flex-col gap-3">
                <p className="text-sm font-semibold text-main m-0">Origen del costo estándar</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <div className="flex flex-col gap-1">
                        <label className="text-xs text-main/60">Modo</label>
                        <SelectBox
                            items={MODES}
                            valueExpr="value"
                            displayExpr="label"
                            value={mode}
                            onValueChanged={(e) => {
                                if (!e.event || !e.value) return;
                                handleModeChange(e.value as TFStandardPriceSyncMode);
                            }}
                            disabled={loading || saving || !canModify}
                            stylingMode="filled"
                            width="100%"
                        />
                    </div>

                    <div className="flex flex-col gap-1">
                        <label className="text-xs text-main/60">Criterio</label>
                        <SelectBox
                            items={aggItems}
                            valueExpr="value"
                            displayExpr="label"
                            value={agg}
                            onValueChanged={(e) => {
                                if (!e.event || !e.value) return;
                                setAgg(e.value as TFStandardPriceSyncAgg);
                            }}
                            disabled={loading || saving || !canModify || mode === "manual"}
                            stylingMode="filled"
                            width="100%"
                        />
                    </div>
                </div>

                <div className="flex justify-end gap-2">
                    <Button
                        text="Descartar"
                        stylingMode="outlined"
                        disabled={!dirty || saving}
                        onClick={() => {
                            if (!saved) return;
                            setMode(saved.mode);
                            setAgg(saved.agg);
                        }}
                    />
                    <Button
                        text={saving ? "Guardando…" : "Guardar"}
                        type="default"
                        stylingMode="contained"
                        disabled={!canModify || !dirty || saving || incompatible}
                        onClick={handleSave}
                        className="!bg-focus-300 !text-variant"
                    />
                </div>
                </div>
            </GenericSectionCard>

            <GenericSectionCard variant="subtle" className="shrink-0">
                <div className="flex flex-col gap-3">
                <p className="text-sm font-semibold text-main m-0">Ejecutar sincronización</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <div className="flex flex-col gap-1">
                        <label className="text-xs text-main/60">Producto</label>
                        <ProductOptionsSelect
                            token={token}
                            companyId={companyId}
                            value={productId || null}
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setProductId(e.value ? String(e.value) : "");
                                setItemId("");
                            }}
                            showClearButton
                            placeholder="Todos"
                            dropDownOptions={{ wrapperAttr: { class: "popup-menu-container" } }}
                            width="100%"
                        />
                    </div>
                    <div className="flex flex-col gap-1">
                        <label className="text-xs text-main/60">Ítem</label>
                        <ItemOptionsSelect
                            token={token}
                            companyId={companyId}
                            productId={productId || null}
                            value={itemId || null}
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setItemId(e.value ? String(e.value) : "");
                            }}
                            showClearButton
                            placeholder="Todos"
                            disabled={!productId}
                            dropDownOptions={{ wrapperAttr: { class: "popup-menu-container" } }}
                            width="100%"
                        />
                    </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                    <CheckBox
                        text="Solo simular"
                        value={dryRun}
                        onValueChanged={(e) => setDryRun(Boolean(e.value))}
                    />
                    <div className="flex items-center gap-2">
                        {dirty && (
                            <span className="text-[11px] text-main/55">Guardá antes de ejecutar</span>
                        )}
                        {saved?.mode === "manual" && !dirty && (
                            <span className="text-[11px] text-main/55">Modo manual: no ejecuta</span>
                        )}
                        <Button
                            text={running ? "Ejecutando…" : dryRun ? "Simular" : "Sincronizar"}
                            type="default"
                            stylingMode="contained"
                            disabled={runBlocked}
                            onClick={handleRun}
                            className="!bg-focus-300 !text-variant"
                        />
                    </div>
                </div>

                {result && (
                    <div className="border-t border-main/10 pt-3 flex flex-col gap-2">
                        <p className="text-[11px] text-main/60 m-0">
                            {result.dryRun ? "Simulación" : "Resultado"} · {result.mode} ·{" "}
                            {result.agg}
                        </p>
                        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2">
                            {COUNTERS.map((c) => (
                                <div
                                    key={c.key}
                                    className="rounded-dx border border-main/10 bg-primary-950/40 px-2.5 py-2"
                                >
                                    <div className="text-[11px] text-main/60">{c.label}</div>
                                    <div className="text-base font-semibold text-main tabular-nums">
                                        {String(result[c.key])}
                                    </div>
                                </div>
                            ))}
                        </div>
                        {result.itemId && (
                            <p className="text-xs text-main m-0">
                                Costo estándar:{" "}
                                <span className="font-semibold">
                                    {result.standardPrice ?? "—"}
                                </span>
                            </p>
                        )}
                    </div>
                )}
                </div>
            </GenericSectionCard>
        </div>
    );
};

export default StandardPriceSyncClient;
