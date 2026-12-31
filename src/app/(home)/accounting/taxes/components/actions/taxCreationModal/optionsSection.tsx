"use client";

import { SectionCard } from "@repo/custom-components";
import { CheckBox, CheckboxContainer } from "@repo/devextreme";
import { GroupItem, SimpleItem } from "devextreme-react/form";
import React, { useCallback } from "react";
import type { TaxFormData, TaxFormSectionShared } from "./types";

export type TaxOptionsSectionProps = TaxFormSectionShared & {
    formData: TaxFormData;
};

const TaxOptionsSection = ({
    isView,
    formRef,
    formData,
}: TaxOptionsSectionProps) => {
    const setFlag = useCallback(
        (field: "isVariable" | "isInternalTax" | "active", value: boolean) => {
            if (isView) return;
            formData[field] = value;
            formRef.current?.instance()?.updateData(field, value);
        },
        [formData, formRef, isView]
    );

    return (
        <GroupItem colSpan={1} colCount={1} cssClass="!p-0 !mt-4">
            <SimpleItem label={{ visible: false }} cssClass="!p-0">
                <SectionCard title="Opciones" bareBody>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 w-full">
                        <CheckboxContainer
                            description="Indica si la alícuota puede variar según el contexto (no es un valor fijo de catálogo)."
                            showTooltip={true}
                            className="bg-primary-0"
                        >
                            <CheckBox
                                label="Es variable"
                                value={!!formData.isVariable}
                                readOnly={isView}
                                disabled={isView}
                                onChange={
                                    isView
                                        ? undefined
                                        : (val) => setFlag("isVariable", val)
                                }
                            />
                        </CheckboxContainer>

                        <CheckboxContainer
                            description="Marca el impuesto como interno (p. ej. percepción/interno) frente a impuestos estándar de factura."
                            showTooltip={true}
                            className="bg-primary-0"
                        >
                            <CheckBox
                                label="Es impuesto interno"
                                value={!!formData.isInternalTax}
                                readOnly={isView}
                                disabled={isView}
                                onChange={
                                    isView
                                        ? undefined
                                        : (val) => setFlag("isInternalTax", val)
                                }
                            />
                        </CheckboxContainer>

                        <CheckboxContainer
                            description="Define si el impuesto está habilitado para usarse en operaciones."
                            showTooltip={true}
                            className="bg-primary-0"
                        >
                            <CheckBox
                                label="Activo"
                                value={formData.active !== false}
                                readOnly={isView}
                                disabled={isView}
                                onChange={
                                    isView
                                        ? undefined
                                        : (val) => setFlag("active", val)
                                }
                            />
                        </CheckboxContainer>
                    </div>
                </SectionCard>
            </SimpleItem>
        </GroupItem>
    );
};

export default React.memo(TaxOptionsSection);
