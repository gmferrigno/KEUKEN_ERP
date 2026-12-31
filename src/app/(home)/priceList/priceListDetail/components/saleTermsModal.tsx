"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Popup, Position, ToolbarItem } from "devextreme-react/popup";
import { NumberBox } from "devextreme-react/number-box";
import notify from "devextreme/ui/notify";
import { Button, SelectBox } from "@repo/devextreme";
import { GenericStatusDot } from "@repo/custom-components";
import { ensureCatalog, useCatalogPackagingLevels } from "@repo/store";
import { useAuth } from "@/contexts/AuthContext";
import { priceListsService } from "@repo/erp-services/priceLists/priceLists.service";

export interface SaleTermsModalTarget {
    pricelistId: string;
    productId: string;
    itemId: string | null;
    label: string;
    minSaleQty: number;
    saleMultiple: number;
    packagingLevelCode: string | null;
    currentScope: string | null;
    knownTermsId?: string | null;
}

interface SaleTermsModalProps {
    isOpen: boolean;
    target: SaleTermsModalTarget | null;
    onClose: () => void;
    onHidden?: () => void;
    onSuccess: (savedTermsId?: string | null) => void;
}

const SCOPE_LABELS: Record<string, string> = {
    item: "Específico del ítem",
    product: "Definido en el producto",
    list: "Heredado de la lista",
};

/** Configura o restablece cantidad mínima y múltiplo de venta por producto o ítem. */
export default function SaleTermsModal({
    isOpen,
    target,
    onClose,
    onHidden,
    onSuccess,
}: SaleTermsModalProps) {
    const { token, currentCompany } = useAuth();
    const packagingLevels = useCatalogPackagingLevels();

    const [minSaleQty, setMinSaleQty] = useState<number>(1);
    const [saleMultiple, setSaleMultiple] = useState<number>(1);
    const [packagingLevelCode, setPackagingLevelCode] = useState<string>("UNIDAD");
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (!isOpen || !target) return;
        setMinSaleQty(Math.max(1, target.minSaleQty || 1));
        setSaleMultiple(Math.max(1, target.saleMultiple || 1));
        setPackagingLevelCode(target.packagingLevelCode || "UNIDAD");
        void ensureCatalog("packagingLevels").catch(console.error);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- seed al abrir / cambiar target clave
    }, [
        isOpen,
        target?.pricelistId,
        target?.productId,
        target?.itemId,
        target?.minSaleQty,
        target?.saleMultiple,
        target?.packagingLevelCode,
    ]);

    const expectedOwnScope = target?.itemId ? "item" : "product";
    const hasOwnOverride = target?.currentScope === expectedOwnScope;

    const scopeLabel = useMemo(() => {
        const scope = target?.currentScope || "list";
        return SCOPE_LABELS[scope] || scope || "Heredado de la lista";
    }, [target?.currentScope]);

    const handleSave = useCallback(async () => {
        if (!target || !token) return;
        const minQ = Math.max(1, Math.trunc(Number(minSaleQty) || 1));
        const mult = Math.max(1, Math.trunc(Number(saleMultiple) || 1));

        if (mult > 1 && minQ % mult !== 0) {
            notify(
                `La cantidad mínima (${minQ}) debe ser múltiplo de ${mult}`,
                "warning",
                3500
            );
            return;
        }

        setLoading(true);
        try {
            const res = await priceListsService.upsertSaleTerms(
                {
                    pricelistId: target.pricelistId,
                    productId: target.productId,
                    itemId: target.itemId,
                    minSaleQty: minQ,
                    saleMultiple: mult,
                    packagingLevelCode: packagingLevelCode || "UNIDAD",
                },
                token,
                currentCompany?.id
            );
            notify("Términos comerciales actualizados", "success", 2500);
            onSuccess(res.id);
            onClose();
        } catch (error: any) {
            console.error("Error saving sale terms:", error);
            notify(
                error instanceof Error && error.message
                    ? error.message
                    : "No se pudieron guardar los términos comerciales",
                "error",
                4000
            );
        } finally {
            setLoading(false);
        }
    }, [
        currentCompany?.id,
        minSaleQty,
        onClose,
        onSuccess,
        packagingLevelCode,
        saleMultiple,
        target,
        token,
    ]);

    const handleResetInheritance = useCallback(async () => {
        if (!target || !token) return;
        setLoading(true);
        try {
            let termsId = target.knownTermsId || null;
            if (!termsId) {
                const currentMin = Math.max(1, target.minSaleQty || 1);
                const currentMult = Math.max(1, target.saleMultiple || 1);
                const alignedMin =
                    currentMult > 1 && currentMin % currentMult !== 0
                        ? currentMult
                        : currentMin;
                const upserted = await priceListsService.upsertSaleTerms(
                    {
                        pricelistId: target.pricelistId,
                        productId: target.productId,
                        itemId: target.itemId,
                        minSaleQty: alignedMin,
                        saleMultiple: currentMult,
                        packagingLevelCode: target.packagingLevelCode || "UNIDAD",
                    },
                    token,
                    currentCompany?.id
                );
                termsId = upserted.id;
            }
            if (termsId) {
                await priceListsService.deleteSaleTerms(
                    termsId,
                    token,
                    currentCompany?.id
                );
            }
            notify("Términos restablecidos a la herencia superior", "success", 2500);
            onSuccess(null);
            onClose();
        } catch (error: any) {
            console.error("Error deleting sale terms:", error);
            notify(
                error instanceof Error && error.message
                    ? error.message
                    : "No se pudieron eliminar los términos comerciales",
                "error",
                4000
            );
        } finally {
            setLoading(false);
        }
    }, [currentCompany?.id, onClose, onSuccess, target, token]);

    const titleNode = (
        <div className="w-full flex items-center justify-between gap-2 min-w-0">
            <div className="flex flex-col gap-0.5 min-w-0">
                <span className="font-semibold text-base truncate">
                    {target?.itemId
                        ? "Términos de venta · ítem"
                        : "Términos de venta · producto"}
                </span>
                {target?.label && (
                    <span className="text-[11px] text-main/60 truncate">
                        {target.label}
                    </span>
                )}
            </div>
            {target && (
                <GenericStatusDot
                    label={hasOwnOverride ? "Override" : "Heredado"}
                    dotColor={
                        hasOwnOverride ? "bg-focus-300" : "bg-main/40"
                    }
                />
            )}
        </div>
    );

    return (
        <Popup
            visible={isOpen}
            onHiding={() => {
                if (!loading) onClose();
            }}
            onHidden={onHidden}
            dragEnabled={false}
            hideOnOutsideClick={!loading}
            showCloseButton={!loading}
            showTitle={true}
            titleRender={() => titleNode}
            width={560}
            height="auto"
            maxHeight="90vh"
            className="custom-popup"
            deferRendering={false}
            onShown={(e) => {
                e.component.repaint();
            }}
        >
            <Position at="center" my="center" />
            <div className="flex flex-col gap-3 p-2 max-h-[70vh] overflow-y-auto custom-scrollbar">
                {target && (
                    <div className="rounded-dx border border-main/10 bg-main/5 px-3 py-2 text-[11px] leading-snug flex flex-col gap-0.5">
                        <span className="text-main/55">Origen actual</span>
                        <span className="text-sm font-medium text-focus-300">
                            {scopeLabel}
                        </span>
                    </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1">
                        <label className="text-xs text-main/60">
                            Cantidad mínima *
                        </label>
                        <NumberBox
                            value={minSaleQty}
                            onValueChanged={(e) =>
                                setMinSaleQty(Number(e.value) || 1)
                            }
                            min={1}
                            format="#0"
                            showSpinButtons={true}
                            stylingMode="filled"
                            width="100%"
                        />
                    </div>
                    <div className="flex flex-col gap-1">
                        <label className="text-xs text-main/60">
                            Múltiplo de venta *
                        </label>
                        <NumberBox
                            value={saleMultiple}
                            onValueChanged={(e) =>
                                setSaleMultiple(Number(e.value) || 1)
                            }
                            min={1}
                            format="#0"
                            showSpinButtons={true}
                            stylingMode="filled"
                            width="100%"
                        />
                    </div>
                </div>

                <div className="flex flex-col gap-1">
                    <label className="text-xs text-main/60">Nivel de empaque</label>
                    <SelectBox
                        items={packagingLevels}
                        valueExpr="code"
                        displayExpr="name"
                        value={packagingLevelCode}
                        onValueChanged={(e) =>
                            setPackagingLevelCode(e.value || "UNIDAD")
                        }
                        placeholder="Seleccione un nivel..."
                        searchEnabled={true}
                        stylingMode="filled"
                        dropDownOptions={{
                            wrapperAttr: { class: "popup-menu-container" },
                        }}
                        width="100%"
                    />
                    <p className="text-[11px] text-main/50 leading-snug mt-1 m-0">
                        Si el múltiplo es mayor a 1, el mínimo debe ser múltiplo
                        exacto en la escala elegida.
                    </p>
                </div>
            </div>

            {hasOwnOverride && (
                <ToolbarItem toolbar="bottom" location="before">
                    <Button
                        text="Restablecer herencia"
                        type="danger"
                        stylingMode="text"
                        onClick={() => {
                            void handleResetInheritance();
                        }}
                        disabled={loading}
                    />
                </ToolbarItem>
            )}
            <ToolbarItem toolbar="bottom" location="after">
                <Button
                    text="Cancelar"
                    stylingMode="text"
                    onClick={onClose}
                    disabled={loading}
                    className="!rounded-dx !bg-main/10"
                />
            </ToolbarItem>
            <ToolbarItem toolbar="bottom" location="after">
                <Button
                    text={loading ? "Guardando..." : "Guardar"}
                    type="default"
                    stylingMode="contained"
                    onClick={() => {
                        void handleSave();
                    }}
                    disabled={loading}
                    className="!bg-focus-300 shadow-lg shadow-black/20 !text-variant"
                />
            </ToolbarItem>
        </Popup>
    );
}
