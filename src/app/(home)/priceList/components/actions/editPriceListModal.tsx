"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Popup, Position, ToolbarItem } from "devextreme-react/popup";
import Form, { GroupItem, SimpleItem } from "devextreme-react/form";
import notify from "devextreme/ui/notify";
import { Button } from "@repo/devextreme";
import { useAuth } from "@/contexts/AuthContext";
import { priceListsService } from "@repo/erp-services/priceLists/priceLists.service";
import { providerService } from "@repo/erp-services/location_services/provider.service";
import { PRICE_LIST_STATES, FIELD_LIMITS } from "@/app/lib/constants/common.constants";
import {
    DISCOUNT_DISPLAY_SCOPE_OPTIONS,
    ROUNDING_METHOD_OPTIONS,
} from "@/app/lib/constants/priceList.constants";
import { IFOptionItem, IFPriceList, IFPriceListUpdate } from "@repo/api-contracts/erp";
import { ensureCatalog, useCatalogPackagingLevels } from "@repo/store";

interface EditPriceListModalProps {
    isOpen: boolean;
    onClose: () => void;
    onHidden?: () => void;
    onSuccess: () => void | Promise<void>;
    priceList: IFPriceList | null;
}

interface EditPriceListFormState {
    name: string;
    state: string;
    supplierId: string | null;
    validFrom: Date | null;
    validTo: Date | null;
    defaultMarginOverCostPct: number;
    defaultMinSaleQty: number;
    defaultSaleMultiple: number;
    defaultSaleTermsPackagingLevelCode: string;
    overrideRounding: boolean;
    roundingMethod: string;
    roundingPrecision: number;
    roundingSurcharge: number;
    maxDiscountPctItem: number;
    maxDiscountPctOrder: number;
    minMarginOverCostPct: number;
    discountDisplayScope: string;
    discountDisplayName: string;
    discountAggregationGroup: string;
}

const ALT_DISCOUNT_OPERATIONS = new Set(["negotiable", "offer", "fixed"]);

const hasRoundingOverride = (pl: IFPriceList | null): boolean => {
    if (!pl?.roundingOverride) return false;
    if (typeof pl.roundingOverride === "boolean") return pl.roundingOverride;
    return (
        pl.roundingOverride.precision != null ||
        pl.roundingOverride.method != null ||
        pl.roundingOverride.surcharge != null
    );
};

const buildFormState = (pl: IFPriceList | null): EditPriceListFormState => ({
    name: pl?.name || "",
    state: pl?.state || "draft",
    supplierId: pl?.supplierId ?? null,
    validFrom: pl?.validFrom ? new Date(pl.validFrom) : null,
    validTo: pl?.validTo ? new Date(pl.validTo) : null,
    defaultMarginOverCostPct: pl?.defaultMarginOverCostPct ?? 0,
    defaultMinSaleQty: pl?.defaultMinSaleQty ?? 1,
    defaultSaleMultiple: pl?.defaultSaleMultiple ?? 1,
    defaultSaleTermsPackagingLevelCode:
        pl?.defaultSaleTermsPackagingLevelCode || "UNIDAD",
    overrideRounding: hasRoundingOverride(pl),
    roundingMethod: pl?.roundingMethod || "HALF_UP",
    roundingPrecision: pl?.roundingPrecision ?? 0.01,
    roundingSurcharge: pl?.roundingSurcharge ?? 0,
    maxDiscountPctItem: pl?.discountPolicy?.maxDiscountPctItem ?? 0,
    maxDiscountPctOrder: pl?.discountPolicy?.maxDiscountPctOrder ?? 0,
    minMarginOverCostPct: pl?.discountPolicy?.minMarginOverCostPct ?? 0,
    discountDisplayScope: pl?.discountDisplayScope || "line",
    discountDisplayName: pl?.discountDisplayName || "",
    discountAggregationGroup: pl?.discountAggregationGroup || "",
});

/** Edita cabecera, vigencia, redondeo, términos por defecto y presentación de descuento de una lista. */
export default function EditPriceListModal({
    isOpen,
    onClose,
    onHidden,
    onSuccess,
    priceList,
}: EditPriceListModalProps) {
    const { token, currentCompany } = useAuth();
    const packagingLevels = useCatalogPackagingLevels();
    const formRef = useRef<any>(null);
    const roundingMethodRef = useRef<any>(null);
    const roundingPrecisionRef = useRef<any>(null);
    const roundingSurchargeRef = useRef<any>(null);
    const [loading, setLoading] = useState(false);
    const [suppliers, setSuppliers] = useState<IFOptionItem[]>([]);
    const [formData, setFormData] = useState<EditPriceListFormState>(() =>
        buildFormState(priceList)
    );

    const operation = (priceList?.pricelistType?.operation || "sale").toLowerCase();
    const isOffer = operation === "offer";
    const isCost = operation === "cost";
    const isAltDiscountList = ALT_DISCOUNT_OPERATIONS.has(operation);

    const syncRoundingDisabled = useCallback((enabled: boolean) => {
        roundingMethodRef.current?.option("disabled", !enabled);
        roundingPrecisionRef.current?.option("disabled", !enabled);
        roundingSurchargeRef.current?.option("disabled", !enabled);
    }, []);

    useEffect(() => {
        if (!isOpen || !priceList) return;
        const nextData = buildFormState(priceList);
        setFormData(nextData);
        void ensureCatalog("packagingLevels").catch(console.error);

        if (isCost && token && (priceList.companyId || currentCompany?.id)) {
            providerService
                .getOptions(
                    {
                        companyId: priceList.companyId || currentCompany?.id,
                        active: true,
                        limit: 200,
                    },
                    token
                )
                .then((res) => setSuppliers(res.items || []))
                .catch(() => setSuppliers([]));
        }

        requestAnimationFrame(() => {
            const formInstance = formRef.current?.instance();
            if (formInstance) {
                formInstance.reset({ ...nextData });
                syncRoundingDisabled(nextData.overrideRounding);
                formInstance.updateDimensions?.();
            }
        });
    }, [isOpen, priceList, isCost, token, currentCompany?.id, syncRoundingDisabled]);

    const toIsoOrUndefined = (val: Date | string | null | undefined): string | undefined => {
        if (!val) return undefined;
        const d = new Date(val);
        return isNaN(d.getTime()) ? undefined : d.toISOString();
    };

    const handleSubmit = useCallback(async () => {
        const formInstance = formRef.current?.instance();
        const result = formInstance?.validate();
        if (!result?.isValid) return;

        if (!priceList?.id) {
            notify("No se encontró la lista de precios a editar", "error", 3000);
            return;
        }
        if (!token) {
            notify("Error de autenticación", "error", 3000);
            return;
        }

        const current: EditPriceListFormState =
            formInstance?.option("formData") || formData;

        const minQty = Math.max(1, Math.trunc(Number(current.defaultMinSaleQty) || 1));
        const saleMult = Math.max(1, Math.trunc(Number(current.defaultSaleMultiple) || 1));
        if (saleMult > 1 && minQty % saleMult !== 0) {
            notify(
                "La cantidad mínima por defecto debe ser múltiplo del múltiplo de venta",
                "warning",
                3500
            );
            return;
        }

        const formattedValidFrom = toIsoOrUndefined(current.validFrom);
        const formattedValidTo = toIsoOrUndefined(current.validTo);
        if (isOffer && (!formattedValidFrom || !formattedValidTo)) {
            notify("Las listas de oferta requieren vigencia desde y hasta", "warning", 3500);
            return;
        }

        const payload: IFPriceListUpdate = {
            name: current.name,
            state: current.state,
            ...(formattedValidFrom !== undefined ? { validFrom: formattedValidFrom } : {}),
            ...(isOffer ? { validTo: formattedValidTo ?? null } : {}),
            defaultMarginOverCostPct: Number(current.defaultMarginOverCostPct) || 0,
            defaultMinSaleQty: minQty,
            defaultSaleMultiple: saleMult,
            defaultSaleTermsPackagingLevelCode:
                current.defaultSaleTermsPackagingLevelCode || "UNIDAD",
            ...(isCost ? { supplierId: current.supplierId || null } : {}),
            maxDiscountPctItem: Number(current.maxDiscountPctItem) || 0,
            maxDiscountPctOrder: Number(current.maxDiscountPctOrder) || 0,
            minMarginOverCostPct: Number(current.minMarginOverCostPct) || 0,
            ...(current.overrideRounding
                ? {
                      roundingMethod: current.roundingMethod || "HALF_UP",
                      roundingPrecision: Number(current.roundingPrecision) || 0.01,
                      roundingSurcharge: Number(current.roundingSurcharge) || 0,
                  }
                : {
                      roundingMethod: null,
                      roundingPrecision: null,
                      roundingSurcharge: null,
                  }),
            ...(isAltDiscountList
                ? {
                      discountDisplayScope: current.discountDisplayScope || "line",
                      discountDisplayName: current.discountDisplayName?.trim() || null,
                      discountAggregationGroup:
                          current.discountAggregationGroup?.trim() || null,
                  }
                : {}),
        };

        setLoading(true);
        try {
            await priceListsService.update(priceList.id, payload, token);
            notify("Lista de precios actualizada exitosamente", "success", 3000);
            await onSuccess();
            onClose();
        } catch (error: any) {
            console.error("Error al actualizar la lista de precios:", error);
            notify(
                error instanceof Error && error.message
                    ? error.message
                    : "Error al actualizar la lista de precios",
                "error",
                3500
            );
        } finally {
            setLoading(false);
        }
    }, [formData, isAltDiscountList, isCost, isOffer, onClose, onSuccess, priceList?.id, token]);

    const formContent = useMemo(
        () => (
            <Form ref={formRef} formData={formData} labelLocation="top">
                <GroupItem colCount={2} caption="Datos generales">
                    <SimpleItem
                        dataField="name"
                        colSpan={2}
                        label={{ text: "Nombre" }}
                        editorType="dxTextBox"
                        editorOptions={{
                            placeholder: "Nombre de la lista de precios",
                            valueChangeEvent: "blur",
                            stylingMode: "filled",
                            maxLength: FIELD_LIMITS.stringLong,
                        }}
                        validationRules={[
                            { type: "required", message: "El nombre es obligatorio" },
                            {
                                type: "stringLength",
                                max: FIELD_LIMITS.stringLong,
                                message: `El nombre no puede superar los ${FIELD_LIMITS.stringLong} caracteres`,
                            },
                        ]}
                    />
                    <SimpleItem
                        dataField="state"
                        label={{ text: "Estado" }}
                        editorType="dxSelectBox"
                        editorOptions={{
                            items: PRICE_LIST_STATES,
                            valueExpr: "value",
                            displayExpr: "label",
                            stylingMode: "filled",
                            dropDownOptions: { wrapperAttr: { class: "popup-menu-container" } },
                        }}
                        validationRules={[{ type: "required", message: "El estado es obligatorio" }]}
                    />
                    <SimpleItem
                        dataField="defaultMarginOverCostPct"
                        label={{ text: "Margen s/Costo por Defecto (%)" }}
                        editorType="dxNumberBox"
                        editorOptions={{
                            min: 0,
                            format: "#,##0.00",
                            showSpinButtons: true,
                            stylingMode: "filled",
                        }}
                    />
                    <SimpleItem
                        dataField="validFrom"
                        colSpan={isOffer ? 1 : 2}
                        label={{ text: "Válido Desde" }}
                        editorType="dxDateBox"
                        editorOptions={{
                            type: "datetime",
                            displayFormat: "dd/MM/yyyy HH:mm",
                            stylingMode: "filled",
                            useMaskBehavior: true,
                        }}
                    />
                    {isOffer && (
                        <SimpleItem
                            dataField="validTo"
                            label={{ text: "Válido Hasta" }}
                            editorType="dxDateBox"
                            editorOptions={{
                                type: "datetime",
                                displayFormat: "dd/MM/yyyy HH:mm",
                                stylingMode: "filled",
                                useMaskBehavior: true,
                            }}
                            validationRules={[
                                {
                                    type: "required",
                                    message: "Obligatorio para listas de oferta",
                                },
                            ]}
                        />
                    )}
                    <SimpleItem
                        dataField="defaultMinSaleQty"
                        label={{ text: "Cantidad Mín. por Defecto" }}
                        editorType="dxNumberBox"
                        editorOptions={{
                            min: 1,
                            format: "#0",
                            showSpinButtons: true,
                            stylingMode: "filled",
                        }}
                    />
                    <SimpleItem
                        dataField="defaultSaleMultiple"
                        label={{ text: "Múltiplo de Venta por Defecto" }}
                        editorType="dxNumberBox"
                        editorOptions={{
                            min: 1,
                            format: "#0",
                            showSpinButtons: true,
                            stylingMode: "filled",
                        }}
                    />
                    <SimpleItem
                        dataField="defaultSaleTermsPackagingLevelCode"
                        colSpan={isCost ? 1 : 2}
                        label={{ text: "Escala de Empaque por Defecto" }}
                        editorType="dxSelectBox"
                        editorOptions={{
                            items: packagingLevels,
                            valueExpr: "code",
                            displayExpr: "name",
                            searchEnabled: true,
                            stylingMode: "filled",
                            dropDownOptions: { wrapperAttr: { class: "popup-menu-container" } },
                        }}
                    />
                    {isCost && (
                        <SimpleItem
                            dataField="supplierId"
                            label={{ text: "Proveedor (Lista Costo)" }}
                            editorType="dxSelectBox"
                            editorOptions={{
                                items: suppliers,
                                valueExpr: "id",
                                displayExpr: "label",
                                showClearButton: true,
                                searchEnabled: true,
                                placeholder: "Sin proveedor específico",
                                stylingMode: "filled",
                                dropDownOptions: {
                                    wrapperAttr: { class: "popup-menu-container" },
                                },
                            }}
                        />
                    )}
                </GroupItem>

                <GroupItem colCount={3} caption="Política de redondeo">
                    <SimpleItem
                        dataField="overrideRounding"
                        colSpan={3}
                        label={{ visible: false }}
                        editorType="dxCheckBox"
                        editorOptions={{
                            text: "Sobrescribir redondeo del tipo de lista",
                            onValueChanged: (e: any) => {
                                if (!e.event) return;
                                syncRoundingDisabled(Boolean(e.value));
                            },
                        }}
                    />
                    <SimpleItem
                        dataField="roundingMethod"
                        label={{ text: "Método" }}
                        editorType="dxSelectBox"
                        editorOptions={{
                            onInitialized: (e: any) => {
                                roundingMethodRef.current = e.component;
                            },
                            items: ROUNDING_METHOD_OPTIONS,
                            valueExpr: "id",
                            displayExpr: "name",
                            stylingMode: "filled",
                            disabled: !formData.overrideRounding,
                            dropDownOptions: { wrapperAttr: { class: "popup-menu-container" } },
                        }}
                    />
                    <SimpleItem
                        dataField="roundingPrecision"
                        label={{ text: "Precisión" }}
                        editorType="dxNumberBox"
                        editorOptions={{
                            onInitialized: (e: any) => {
                                roundingPrecisionRef.current = e.component;
                            },
                            min: 0.0001,
                            step: 0.01,
                            format: "#,##0.####",
                            stylingMode: "filled",
                            disabled: !formData.overrideRounding,
                        }}
                    />
                    <SimpleItem
                        dataField="roundingSurcharge"
                        label={{ text: "Ajuste / Recargo" }}
                        editorType="dxNumberBox"
                        editorOptions={{
                            onInitialized: (e: any) => {
                                roundingSurchargeRef.current = e.component;
                            },
                            step: 0.01,
                            format: "#,##0.##",
                            stylingMode: "filled",
                            disabled: !formData.overrideRounding,
                        }}
                    />
                </GroupItem>

                <GroupItem colCount={3} caption="Límites de descuento">
                    <SimpleItem
                        dataField="maxDiscountPctItem"
                        label={{ text: "Máx. Dto. Línea (%)" }}
                        editorType="dxNumberBox"
                        editorOptions={{
                            min: 0,
                            max: 100,
                            format: "#,##0.##",
                            stylingMode: "filled",
                        }}
                    />
                    <SimpleItem
                        dataField="maxDiscountPctOrder"
                        label={{ text: "Máx. Dto. Pedido (%)" }}
                        editorType="dxNumberBox"
                        editorOptions={{
                            min: 0,
                            max: 100,
                            format: "#,##0.##",
                            stylingMode: "filled",
                        }}
                    />
                    <SimpleItem
                        dataField="minMarginOverCostPct"
                        label={{ text: "Margen Mín. s/Costo (%)" }}
                        editorType="dxNumberBox"
                        editorOptions={{
                            format: "#,##0.##",
                            stylingMode: "filled",
                        }}
                    />
                </GroupItem>

                {isAltDiscountList && (
                    <GroupItem colCount={3} caption="Presentación del descuento">
                        <SimpleItem
                            dataField="discountDisplayScope"
                            label={{ text: "Ubicación" }}
                            editorType="dxSelectBox"
                            editorOptions={{
                                items: DISCOUNT_DISPLAY_SCOPE_OPTIONS,
                                valueExpr: "id",
                                displayExpr: "name",
                                stylingMode: "filled",
                                dropDownOptions: {
                                    wrapperAttr: { class: "popup-menu-container" },
                                },
                            }}
                        />
                        <SimpleItem
                            dataField="discountDisplayName"
                            label={{ text: "Etiqueta en comprobante" }}
                            editorType="dxTextBox"
                            editorOptions={{
                                placeholder: "Ej: Acuerdo comercial",
                                stylingMode: "filled",
                            }}
                        />
                        <SimpleItem
                            dataField="discountAggregationGroup"
                            label={{ text: "Grupo de agregación" }}
                            editorType="dxTextBox"
                            editorOptions={{
                                placeholder: "Clave en pie",
                                stylingMode: "filled",
                            }}
                        />
                    </GroupItem>
                )}
            </Form>
        ),
        [
            formData,
            isAltDiscountList,
            isCost,
            isOffer,
            packagingLevels,
            suppliers,
            syncRoundingDisabled,
        ]
    );

    return (
        <Popup
            visible={isOpen}
            onHiding={onClose}
            onHidden={onHidden}
            onShown={(e) => {
                e.component.repaint();
                syncRoundingDisabled(formData.overrideRounding);
            }}
            dragEnabled={false}
            hideOnOutsideClick={!loading}
            showCloseButton={!loading}
            showTitle={true}
            title="Editar Lista de Precios"
            width={680}
            maxHeight="90vh"
            height="auto"
        >
            <Position at="center" my="center" />
            <div className="p-4 max-h-[75vh] overflow-y-auto custom-scrollbar">
                {formContent}
            </div>

            <ToolbarItem toolbar="bottom" location="after">
                <Button
                    text="Cancelar"
                    onClick={onClose}
                    disabled={loading}
                    stylingMode="text"
                    className="!bg-main/10"
                />
            </ToolbarItem>
            <ToolbarItem toolbar="bottom" location="after">
                <Button
                    text={loading ? "Guardando..." : "Guardar Cambios"}
                    type="default"
                    stylingMode="contained"
                    onClick={handleSubmit}
                    disabled={loading}
                    className="!bg-focus-300 !text-variant"
                />
            </ToolbarItem>
        </Popup>
    );
}
