'use client';

import { useCallback, useRef, useState } from "react";
import { LoadPanel } from "devextreme-react/load-panel";
import { TextBox } from "devextreme-react/text-box";
import notify from "devextreme/ui/notify";
import { FIELD_LIMITS } from "@/app/lib/constants/common.constants";
import { stockService } from "@repo/erp-services/stock.service";
import { IFArticleStock } from "@repo/api-contracts/erp";
import { GenericSectionCard } from "@repo/custom-components";
import { Button } from '@repo/devextreme';
import GenericEmpty from "@/components/GenericEmpty";
import { useAuth } from "@/contexts/AuthContext";

const ArticleStockSearch = () => {
    const [isLoading, setIsLoading] = useState(false);
    const [stockDetail, setStockDetail] = useState<IFArticleStock | null>(null);
    const [hasSearched, setHasSearched] = useState(false);

    const [locationId, setLocationId] = useState("");
    const [itemId, setItemId] = useState("");
    const isFetchingRef = useRef(false);

    const { token, currentCompany } = useAuth();

    const handleSearch = useCallback(async () => {
        if (!locationId || !itemId || isFetchingRef.current) {
            if (!isFetchingRef.current) notify("Por favor ingrese ambos parámetros de búsqueda", "warning", 3000);
            return;
        }

        setIsLoading(true);
        isFetchingRef.current = true;
        setHasSearched(true);
        setStockDetail(null);

        try {
            const response = await stockService.getArticleStock({
                locationId: locationId,
                itemId: itemId
            }, token, currentCompany?.id);

            if (response) {
                setStockDetail(response);
            } else {
                notify("No se encontró stock para los criterios ingresados", "info", 3000);
            }
        } catch (error: any) {
            console.error("Error loading article stock:", error);
            const errorMessage = error instanceof Error && error.message
                ? error.message
                : "Error al consultar el stock. Verifique los datos.";
            notify(errorMessage, "error", 3000);
        } finally {
            setIsLoading(false);
            isFetchingRef.current = false;
        }
    }, [locationId, itemId, token, currentCompany?.id]);

    return (
        <div className="flex flex-col w-full h-full min-h-0 gap-2 overflow-hidden">
            <LoadPanel
                visible={isLoading}
                showPane={false}
                message="Consultando disponibilidad..."
            />

            <GenericSectionCard
                className="shrink-0 !border-variant/20 !p-1 !gap-1.5"
                bodyClassName="!p-2 !border-variant/20"
            >
                <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-x-2 gap-y-1.5">
                    <div className="flex flex-col gap-0.5 col-span-2">
                        <label className="text-[11px] text-main/60 leading-tight">
                            Artículo
                        </label>
                        <TextBox
                            value={itemId}
                            valueChangeEvent="keyup"
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setItemId(e.value || "");
                            }}
                            placeholder="ID o SKU"
                            stylingMode="filled"
                            maxLength={FIELD_LIMITS.stringLong}
                            onEnterKey={handleSearch}
                            width="100%"
                        />
                    </div>
                    <div className="flex flex-col gap-0.5 col-span-2">
                        <label className="text-[11px] text-main/60 leading-tight">
                            Ubicación
                        </label>
                        <TextBox
                            value={locationId}
                            valueChangeEvent="keyup"
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setLocationId(e.value || "");
                            }}
                            placeholder="ID o ruta"
                            stylingMode="filled"
                            maxLength={FIELD_LIMITS.stringLong}
                            onEnterKey={handleSearch}
                            width="100%"
                        />
                    </div>
                    <div className="flex items-end justify-end gap-1.5 col-span-2 md:col-span-1 md:col-start-4 xl:col-start-8">
                        <Button
                            text={isLoading ? "…" : "Consultar"}
                            type="default"
                            stylingMode="contained"
                            onClick={handleSearch}
                            disabled={!locationId || !itemId || isLoading}
                            className="!bg-focus-300 !text-variant"
                        />
                    </div>
                </div>
            </GenericSectionCard>

            <div className="flex-1 min-h-0 flex flex-col overflow-auto">
                {stockDetail ? (
                    <div className="flex flex-col gap-2">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 shrink-0">
                            <div className="rounded-dx border border-variant/15 bg-primary-0/60 px-2 py-1.5">
                                <div className="text-[10px] uppercase tracking-wide text-main/45 leading-none mb-0.5">
                                    Disponible
                                </div>
                                <div className="text-sm font-medium text-main/90 tabular-nums leading-tight">
                                    {stockDetail.available}
                                </div>
                            </div>
                            <div className="rounded-dx border border-variant/15 bg-primary-0/60 px-2 py-1.5">
                                <div className="text-[10px] uppercase tracking-wide text-main/45 leading-none mb-0.5">
                                    U.M.
                                </div>
                                <div className="text-sm font-medium text-main/90 leading-tight">
                                    {stockDetail.uomName || "—"}
                                </div>
                            </div>
                            <div className="rounded-dx border border-variant/15 bg-primary-0/60 px-2 py-1.5">
                                <div className="text-[10px] uppercase tracking-wide text-main/45 leading-none mb-0.5">
                                    SKU
                                </div>
                                <div className="text-sm font-medium text-main/90 font-mono leading-tight">
                                    {stockDetail.itemSku || "—"}
                                </div>
                            </div>
                            <div className="rounded-dx border border-variant/15 bg-primary-0/60 px-2 py-1.5 flex items-center justify-between gap-1">
                                <div className="min-w-0">
                                    <div className="text-[10px] uppercase tracking-wide text-main/45 leading-none mb-0.5">
                                        Ítem
                                    </div>
                                    <div className="text-sm font-medium text-main/90 leading-tight truncate">
                                        {stockDetail.itemName || "—"}
                                    </div>
                                </div>
                                <Button
                                    icon="refresh"
                                    type="default"
                                    stylingMode="text"
                                    onClick={handleSearch}
                                    disabled={isLoading}
                                    hint="Actualizar"
                                    className="!min-w-0 shrink-0 text-main hover:!text-focus-300"
                                />
                            </div>
                        </div>

                        <GenericSectionCard
                            className="shrink-0 !border-variant/20 !p-1 !gap-1.5"
                            bodyClassName="!p-2 !border-variant/20"
                        >
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5">
                                <div className="flex flex-col gap-0.5">
                                    <span className="text-[10px] uppercase tracking-wide text-main/45 leading-none">
                                        Producto
                                    </span>
                                    <span className="text-sm text-main/90 leading-tight">
                                        {stockDetail.productName || "—"}
                                    </span>
                                </div>
                                <div className="flex flex-col gap-0.5">
                                    <span className="text-[10px] uppercase tracking-wide text-main/45 leading-none">
                                        Ubicación
                                    </span>
                                    <span className="text-sm text-main/90 leading-tight">
                                        {stockDetail.locationName || "—"}
                                    </span>
                                </div>
                            </div>
                        </GenericSectionCard>
                    </div>
                ) : hasSearched && !isLoading ? (
                    <GenericEmpty
                        icon="dx-icon-taskrejected"
                        title="Sin Stock Registrado"
                        description="No hay existencia de este artículo en el nodo consultado."
                        className="h-full"
                    />
                ) : !isLoading ? (
                    <GenericEmpty
                        title="Esperando consulta..."
                        description="Ingresá un artículo y ubicación para conocer la disponibilidad."
                        className="h-full"
                    />
                ) : null}
            </div>
        </div>
    );
};

export default ArticleStockSearch;
