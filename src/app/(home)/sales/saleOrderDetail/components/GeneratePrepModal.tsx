"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckBox } from "devextreme-react/check-box";
import DateBox from "devextreme-react/date-box";
import { Popup } from "devextreme-react/popup";
import { Button, SelectBox } from "@repo/devextreme";
import { IFSaleOrderLifecycle } from "@repo/api-contracts/erp";
import { saleOrdersService } from "@repo/erp-services/priceLists/saleOrders.service";
import { parseSaleOrderError, SaleOrderError } from "@repo/erp-services/errors/saleOrders.errors";
import { useAuth } from "@/contexts/AuthContext";
import { createLocationsDataSource, getLocationLabel } from "./locationOptions";

interface GeneratePrepModalProps {
    isOpen: boolean;
    saleOrderId: string;
    saleOrderName: string;
    onClose: () => void;
    onGenerated: (result: IFSaleOrderLifecycle) => void;
}

const toIsoDate = (value: string | number | Date): string => {
    const d = new Date(value);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
};

/** Genera transferencias de preparación sobre las cantidades pendientes de un pedido confirmado. */
export default function GeneratePrepModal({
    isOpen,
    saleOrderId,
    saleOrderName,
    onClose,
    onGenerated,
}: GeneratePrepModalProps) {
    const { token, currentCompany } = useAuth();
    const [locationId, setLocationId] = useState<string | null>(null);
    const [locationDestId, setLocationDestId] = useState<string | null>(null);
    const [allowPartial, setAllowPartial] = useState(false);
    const [promiseDate, setPromiseDate] = useState<string | number | Date | null>(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<SaleOrderError | null>(null);

    const originDataSource = useMemo(
        () => (isOpen && token ? createLocationsDataSource(token) : []),
        [isOpen, token]
    );
    const destDataSource = useMemo(
        () => (isOpen && token ? createLocationsDataSource(token) : []),
        [isOpen, token]
    );

    useEffect(() => {
        if (!isOpen) return;
        setLocationId(null);
        setLocationDestId(null);
        setAllowPartial(false);
        setPromiseDate(null);
        setError(null);
    }, [isOpen, saleOrderId]);

    const canSubmit = Boolean(locationId && locationDestId) && !saving;

    const handleSubmit = async () => {
        if (!token || !locationId || !locationDestId || saving) return;
        setSaving(true);
        setError(null);
        try {
            const result = await saleOrdersService.generatePrep(
                saleOrderId,
                {
                    locationId,
                    locationDestId,
                    ...(allowPartial ? { allowPartial: true } : {}),
                    ...(allowPartial && promiseDate ? { promiseDate: toIsoDate(promiseDate) } : {}),
                },
                token,
                currentCompany?.id
            );
            onGenerated(result);
        } catch (err) {
            setError(parseSaleOrderError(err, "No se pudo generar la preparación"));
        } finally {
            setSaving(false);
        }
    };

    return (
        <Popup
            visible={isOpen}
            onHiding={() => {
                if (!saving) onClose();
            }}
            dragEnabled={false}
            hideOnOutsideClick={!saving}
            showCloseButton={!saving}
            showTitle={true}
            title={`Generar preparación — ${saleOrderName}`}
            width={560}
            height="auto"
            className="rounded-dx"
        >
            <div className="flex flex-col gap-4 p-2 max-h-[78vh] overflow-y-auto custom-scrollbar">
                <p className="text-sm text-main/80">
                    Genera preparación solo por la cantidad pendiente del pedido, sin duplicar lo ya preparado.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1.5">
                        <label className="text-sm font-medium text-main/80">Ubicación de origen *</label>
                        <SelectBox
                            dataSource={originDataSource}
                            valueExpr="id"
                            displayExpr={getLocationLabel}
                            searchExpr="label"
                            searchTimeout={300}
                            value={locationId}
                            onValueChanged={(e) => setLocationId(e.value || null)}
                            placeholder="Buscar ubicación..."
                            disabled={saving}
                            dropDownOptions={{ wrapperAttr: { class: "popup-menu-container" } }}
                            width="100%"
                        />
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <label className="text-sm font-medium text-main/80">Ubicación de destino *</label>
                        <SelectBox
                            dataSource={destDataSource}
                            valueExpr="id"
                            displayExpr={getLocationLabel}
                            searchExpr="label"
                            searchTimeout={300}
                            value={locationDestId}
                            onValueChanged={(e) => setLocationDestId(e.value || null)}
                            placeholder="Buscar ubicación..."
                            disabled={saving}
                            dropDownOptions={{ wrapperAttr: { class: "popup-menu-container" } }}
                            width="100%"
                        />
                    </div>
                </div>

                <div className="flex flex-col gap-2">
                    <CheckBox
                        text="Permitir preparación parcial (crea backorder por el faltante)"
                        value={allowPartial}
                        onValueChanged={(e) => setAllowPartial(Boolean(e.value))}
                        disabled={saving}
                    />
                    {allowPartial && (
                        <div className="flex flex-col gap-1.5 max-w-xs">
                            <label className="text-xs font-medium text-main/70">
                                Fecha promesa para el backorder (opcional)
                            </label>
                            <DateBox
                                type="date"
                                value={promiseDate}
                                onValueChanged={(e) => setPromiseDate(e.value ?? null)}
                                displayFormat="dd/MM/yyyy"
                                showClearButton
                                stylingMode="filled"
                                disabled={saving}
                                className="!rounded-dx"
                            />
                        </div>
                    )}
                </div>

                {error && (
                    <div
                        role="alert"
                        className="rounded-dx border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-main"
                    >
                        {error.message}
                    </div>
                )}

                <div className="flex justify-end gap-2 pt-3 border-t border-main/10">
                    <Button text="Cancelar" stylingMode="text" onClick={onClose} disabled={saving} />
                    <Button
                        text={saving ? "Generando..." : "Generar preparación"}
                        type="default"
                        stylingMode="contained"
                        onClick={() => void handleSubmit()}
                        disabled={!canSubmit}
                        className="!bg-focus-300 !text-variant"
                    />
                </div>
            </div>
        </Popup>
    );
}
