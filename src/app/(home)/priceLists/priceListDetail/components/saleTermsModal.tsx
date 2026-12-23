"use client";

import { useCallback, useEffect, useState } from "react";
import { Popup } from "devextreme-react/popup";
import { NumberBox } from "devextreme-react/number-box";
import notify from "devextreme/ui/notify";
import { Button, SelectBox } from "@repo/devextreme";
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

/** Configura o restablece cantidad mínima (MOQ) y múltiplo de venta por producto o ítem. */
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
    }, [isOpen, target]);

    const expectedOwnScope = target?.itemId ? "item" : "product";
    const hasOwnOverride = target?.currentScope === expectedOwnScope;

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
                await priceListsService.deleteSaleTerms(termsId, token, currentCompany?.id);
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
            title={
                target?.itemId
                    ? "Términos de Venta (Ítem)"
                    : "Términos de Venta (Producto)"
            }
            width={520}
            height="auto"
            className="rounded-dx"
        >
            <div className="flex flex-col gap-4 p-2">
                {target && (
                    <div className="rounded-dx bg-main/5 border border-main/10 px-3 py-2 text-xs flex flex-col gap-1">
                        <span className="font-semibold text-main truncate">
                            {target.label}
                        </span>
                        <span className="text-main/60">
                            Origen actual:{" "}
                            <strong className="text-focus-300">
                                {SCOPE_LABELS[target.currentScope || "list"] ||
                                    target.currentScope ||
                                    "Heredado de la lista"}
                            </strong>
                        </span>
                    </div>
                )}

                <div className="grid grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1.5">
                        <label className="text-sm font-medium text-main/80">
                            Cantidad Mínima (MOQ) *
                        </label>
                        <NumberBox
                            value={minSaleQty}
                            onValueChanged={(e) => setMinSaleQty(Number(e.value) || 1)}
                            min={1}
                            format="#0"
                            showSpinButtons={true}
                            stylingMode="filled"
                            width="100%"
                        />
                    </div>

                    <div className="flex flex-col gap-1.5">
                        <label className="text-sm font-medium text-main/80">
                            Múltiplo de Venta *
                        </label>
                        <NumberBox
                            value={saleMultiple}
                            onValueChanged={(e) => setSaleMultiple(Number(e.value) || 1)}
                            min={1}
                            format="#0"
                            showSpinButtons={true}
                            stylingMode="filled"
                            width="100%"
                        />
                    </div>
                </div>

                <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-medium text-main/80">
                        Escala de Empaque
                    </label>
                    <SelectBox
                        items={packagingLevels}
                        valueExpr="code"
                        displayExpr="name"
                        value={packagingLevelCode}
                        onValueChanged={(e) =>
                            setPackagingLevelCode(e.value || "UNIDAD")
                        }
                        placeholder="UNIDAD (U.M. base)"
                        searchEnabled={true}
                        stylingMode="filled"
                        dropDownOptions={{
                            wrapperAttr: { class: "popup-menu-container" },
                        }}
                        width="100%"
                    />
                    <span className="text-xs text-main/50">
                        Si el múltiplo es mayor a 1, el mínimo debe ser múltiplo exacto en la escala elegida.
                    </span>
                </div>

                <div className="flex items-center justify-between gap-2 mt-2 pt-3 border-t border-main/10">
                    <div>
                        {hasOwnOverride && (
                            <Button
                                text="Restablecer herencia"
                                type="danger"
                                stylingMode="text"
                                onClick={handleResetInheritance}
                                disabled={loading}
                            />
                        )}
                    </div>
                    <div className="flex gap-2">
                        <Button
                            text="Cancelar"
                            stylingMode="text"
                            onClick={onClose}
                            disabled={loading}
                        />
                        <Button
                            text={loading ? "Guardando..." : "Guardar"}
                            type="default"
                            stylingMode="contained"
                            onClick={handleSave}
                            disabled={loading}
                            className="!bg-focus-300 !text-variant"
                        />
                    </div>
                </div>
            </div>
        </Popup>
    );
}
