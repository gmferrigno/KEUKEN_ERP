"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import notify from "devextreme/ui/notify";
import { CheckBox } from "devextreme-react";
import { canDo } from "@repo/access";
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

const MODES: { value: TFStandardPriceSyncMode; label: string; hint: string }[] = [
    { value: "manual", label: "Manual", hint: "El costo se carga a mano; no se sincroniza." },
    { value: "cost_list", label: "Lista de costo", hint: "Toma el precio de las listas de costo de proveedores." },
    { value: "last_invoice", label: "Última factura", hint: "Toma el precio de la última factura de compra (90 días)." },
    { value: "last_receipt", label: "Última recepción", hint: "Toma el precio de la última recepción de mercadería." },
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
    { key: "skippedEmpty", label: "Sin dato de costo" },
    { key: "skippedFx", label: "Sin cotización" },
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

/** Configura y ejecuta la sincronización de `standard_price` (F6) de la compañía actual. */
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
                    ? "Simulación finalizada (no se escribió nada)"
                    : `Sincronización finalizada: ${res.updated} actualizado(s)`,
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

    const modeHint = MODES.find((m) => m.value === mode)?.hint;
    const runBlocked = !canModify || running || dirty || saved?.mode === "manual";

    return (
        <div className="flex flex-col w-full h-full overflow-auto gap-4 p-1">
            <section className="rounded-dx border border-main/10 p-4 bg-primary-900/40 flex flex-col gap-3">
                <div>
                    <h2 className="text-base font-semibold text-main">Origen del costo estándar</h2>
                    <p className="text-xs text-main/60">
                        Define de dónde se toma el costo estándar de los artículos de{" "}
                        {currentCompany?.name || "la compañía"}.
                    </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1.5">
                        <label className="text-sm font-medium text-main/80">Modo</label>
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
                        {modeHint && <span className="text-xs text-main/55">{modeHint}</span>}
                    </div>

                    <div className="flex flex-col gap-1.5">
                        <label className="text-sm font-medium text-main/80">
                            Criterio con varios precios
                        </label>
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
                        {mode === "cost_list" && (
                            <span className="text-xs text-main/55">
                                La lista de costo no admite promedio ponderado por cantidad.
                            </span>
                        )}
                    </div>
                </div>

                <div className="flex justify-end gap-2">
                    <Button
                        text="Descartar"
                        stylingMode="text"
                        disabled={!dirty || saving}
                        onClick={() => {
                            if (!saved) return;
                            setMode(saved.mode);
                            setAgg(saved.agg);
                        }}
                    />
                    <Button
                        text={saving ? "Guardando…" : "Guardar configuración"}
                        type="default"
                        stylingMode="contained"
                        disabled={!canModify || !dirty || saving || incompatible}
                        onClick={handleSave}
                        className="bg-focus-300! rounded-dx! text-variant!"
                    />
                </div>
            </section>

            <section className="rounded-dx border border-main/10 p-4 bg-primary-900/40 flex flex-col gap-3">
                <div>
                    <h2 className="text-base font-semibold text-main">Ejecutar sincronización</h2>
                    <p className="text-xs text-main/60">
                        Usa la configuración guardada. Sin artículo se procesan todos los de la
                        compañía; con artículo, solo ese. Con simulación no se escribe nada.
                    </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1.5">
                        <label className="text-sm font-medium text-main/80">
                            Producto (opcional)
                        </label>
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
                            placeholder="Todos los productos"
                            dropDownOptions={{ wrapperAttr: { class: "popup-menu-container" } }}
                            width="100%"
                        />
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <label className="text-sm font-medium text-main/80">
                            Ítem (opcional)
                        </label>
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
                            placeholder="Todos los ítems"
                            disabled={!productId}
                            dropDownOptions={{ wrapperAttr: { class: "popup-menu-container" } }}
                            width="100%"
                        />
                    </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                    <CheckBox
                        text="Solo simular (no escribir)"
                        value={dryRun}
                        onValueChanged={(e) => setDryRun(Boolean(e.value))}
                    />
                    <div className="flex items-center gap-3">
                        {dirty && (
                            <span className="text-xs text-main/55">
                                Guardá la configuración antes de ejecutar.
                            </span>
                        )}
                        {saved?.mode === "manual" && !dirty && (
                            <span className="text-xs text-main/55">
                                En modo manual no se puede ejecutar.
                            </span>
                        )}
                        <Button
                            text={running ? "Ejecutando…" : dryRun ? "Simular" : "Sincronizar ahora"}
                            type="default"
                            stylingMode="contained"
                            disabled={runBlocked}
                            onClick={handleRun}
                            className="bg-focus-300! rounded-dx! text-variant!"
                        />
                    </div>
                </div>

                {result && (
                    <div className="border-t border-main/10 pt-3 flex flex-col gap-2">
                        <div className="text-xs text-main/60">
                            {result.dryRun ? "Simulación" : "Sincronización"} · modo{" "}
                            <strong className="text-main">{result.mode}</strong> · criterio{" "}
                            <strong className="text-main">{result.agg}</strong>
                        </div>
                        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2">
                            {COUNTERS.map((c) => (
                                <div
                                    key={c.key}
                                    className="rounded-dx border border-main/10 bg-main/5 px-3 py-2"
                                >
                                    <div className="text-[11px] text-main/60">{c.label}</div>
                                    <div className="text-lg font-semibold text-main">
                                        {String(result[c.key])}
                                    </div>
                                </div>
                            ))}
                        </div>
                        {result.itemId && (
                            <div className="text-sm text-main">
                                Costo estándar resultante:{" "}
                                <strong>{result.standardPrice ?? "—"}</strong>
                            </div>
                        )}
                    </div>
                )}
            </section>
        </div>
    );
};

export default StandardPriceSyncClient;
