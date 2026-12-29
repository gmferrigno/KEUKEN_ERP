"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import CustomStore from "devextreme/data/custom_store";
import DataSource from "devextreme/data/data_source";
import { Popup } from "devextreme-react/popup";
import { hasScope } from "@repo/access";
import { Button, SelectBox } from "@repo/devextreme";
import { IFOptionItem, IFSaleOrderLifecycle } from "@repo/api-contracts/erp";
import { saleOrdersService } from "@repo/erp-services/priceLists/saleOrders.service";
import { locationService } from "@repo/erp-services/warehouse/locations.service";
import { useAuth } from "@/contexts/AuthContext";
import { CREDIT_OVERRIDE_SCOPE } from "@/app/lib/constants/saleOrder.constants";
import { parseSaleOrderError, SaleOrderError } from "@repo/erp-services/errors/saleOrders.errors";

interface ConfirmSaleOrderModalProps {
    isOpen: boolean;
    saleOrderId: string;
    saleOrderName: string;
    onClose: () => void;
    onConfirmed: (result: IFSaleOrderLifecycle) => void;
    onNotConfirmable: () => void;
}

const createLocationsDataSource = (token: string) => {
    const loaded = new Map<string, IFOptionItem>();
    return new DataSource({
        paginate: true,
        pageSize: 50,
        store: new CustomStore({
            key: "id",
            load: async (loadOptions) => {
                const res = await locationService.getOptions(
                    {
                        q: loadOptions.searchValue || undefined,
                        limit: loadOptions.take || 50,
                        offset: loadOptions.skip || 0,
                    },
                    token
                );
                res.items.forEach((item) => loaded.set(item.id, item));
                return { data: res.items, totalCount: res.metadata.totalItems };
            },
            byKey: async (key) => loaded.get(key) ?? { id: key, label: key },
        }),
    });
};

const getLocationLabel = (item: IFOptionItem | null) =>
    item ? (item.code && item.code !== item.label ? `${item.code} - ${item.label}` : item.label) : "";

/** Confirma el pedido. Sin ubicaciones se confirma igual, pero no se genera la preparación. */
export default function ConfirmSaleOrderModal({
    isOpen,
    saleOrderId,
    saleOrderName,
    onClose,
    onConfirmed,
    onNotConfirmable,
}: ConfirmSaleOrderModalProps) {
    const { token, currentCompany, isSuperAdmin, effectiveScopes } = useAuth();
    const [locationId, setLocationId] = useState<string | null>(null);
    const [locationDestId, setLocationDestId] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<SaleOrderError | null>(null);

    const canOverrideCredit = isSuperAdmin || hasScope(effectiveScopes, CREDIT_OVERRIDE_SCOPE);
    const isCreditBlocked = Boolean(error?.creditBlocks.length);
    const hasIncompleteLocations = Boolean(locationId) !== Boolean(locationDestId);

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
        setError(null);
    }, [isOpen, saleOrderId]);

    const handleConfirm = async (forceCreditOverride: boolean) => {
        if (!token || saving || hasIncompleteLocations) return;
        setSaving(true);
        setError(null);
        try {
            const result = await saleOrdersService.confirm(
                saleOrderId,
                {
                    ...(forceCreditOverride ? { forceCreditOverride: true } : {}),
                    ...(locationId && locationDestId ? { locationId, locationDestId } : {}),
                },
                token,
                currentCompany?.id
            );
            onConfirmed(result);
        } catch (err) {
            const parsed = parseSaleOrderError(err, "No se pudo confirmar el pedido");
            setError(parsed);
            if (parsed.code === "SALE_ORDER_NOT_CONFIRMABLE") onNotConfirmable();
        } finally {
            setSaving(false);
        }
    };

    return (
        <Popup
            visible={isOpen}
            onHiding={onClose}
            dragEnabled={false}
            hideOnOutsideClick={!saving}
            showCloseButton={!saving}
            showTitle={true}
            title={`Confirmar pedido ${saleOrderName}`}
            width={560}
            height="auto"
            className="rounded-dx"
        >
            <div className="flex flex-col gap-4 p-2 max-h-[78vh] overflow-y-auto custom-scrollbar">
                <p className="text-sm text-main/80">
                    Las ubicaciones son opcionales. Sin ellas el pedido se confirma, pero queda sin preparación.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1.5">
                        <label className="text-sm font-medium text-main/80">Ubicación de origen</label>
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
                        <label className="text-sm font-medium text-main/80">Ubicación de destino</label>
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

                {hasIncompleteLocations && (
                    <p className="text-xs text-amber-500">
                        Elegí las dos ubicaciones o dejá ambas vacías.
                    </p>
                )}

                {error && (
                    <div
                        role="alert"
                        className="rounded-dx border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-main flex flex-col gap-1"
                    >
                        {isCreditBlocked ? (
                            <>
                                <span className="font-semibold">El pedido está bloqueado por crédito</span>
                                {error.creditBlocks.map((text) => (
                                    <span key={text}>{text}</span>
                                ))}
                                {!canOverrideCredit && (
                                    <span className="text-xs text-main/60">
                                        Tiene que confirmarlo un usuario con permiso para omitir el bloqueo.
                                    </span>
                                )}
                            </>
                        ) : (
                            <span>{error.message}</span>
                        )}
                        {error.code === "MISSING_EXCHANGE_RATE" && (
                            <Link
                                href="/localization/currencyRates"
                                target="_blank"
                                className="text-focus-300 underline self-start"
                            >
                                Ir a tipos de cambio
                            </Link>
                        )}
                    </div>
                )}

                <div className="flex justify-end gap-2 pt-3 border-t border-main/10">
                    <Button text="Volver" stylingMode="text" onClick={onClose} disabled={saving} />
                    {isCreditBlocked && canOverrideCredit && (
                        <Button
                            text="Confirmar omitiendo el bloqueo"
                            type="danger"
                            stylingMode="outlined"
                            onClick={() => void handleConfirm(true)}
                            disabled={saving || hasIncompleteLocations}
                        />
                    )}
                    <Button
                        text={saving ? "Confirmando..." : isCreditBlocked ? "Reintentar" : "Confirmar pedido"}
                        type="default"
                        stylingMode="contained"
                        onClick={() => void handleConfirm(false)}
                        disabled={saving || hasIncompleteLocations}
                        className="!bg-focus-300 !text-variant"
                    />
                </div>
            </div>
        </Popup>
    );
}
