"use client";

import { FormSectionCard } from "@repo/devextreme";
import { Item } from "devextreme-react/form";
import React, { useMemo } from "react";
import { TAX_FIELD_LABELS, TAX_SELECT_OPTIONS } from "./constants";
import type { TaxFormSectionShared } from "./types";

const TaxCalculationSection = ({ isView }: TaxFormSectionShared) => {
    const rateStorageEditorOptions = useMemo(
        () => ({
            items: TAX_SELECT_OPTIONS.rateStorage,
            valueExpr: "id",
            displayExpr: "name",
            searchEnabled: !isView,
            readOnly: isView,
            stylingMode: "filled" as const,
            placeholder: "Seleccione almacenamiento...",
            dropDownOptions: { wrapperAttr: { class: "popup-menu-container" } },
        }),
        [isView]
    );

    const nominalBasisEditorOptions = useMemo(
        () => ({
            items: TAX_SELECT_OPTIONS.nominalBasis,
            valueExpr: "id",
            displayExpr: "name",
            searchEnabled: !isView,
            readOnly: isView,
            stylingMode: "filled" as const,
            placeholder: "Seleccione base nominal...",
            dropDownOptions: { wrapperAttr: { class: "popup-menu-container" } },
        }),
        [isView]
    );

    const baseCalculationEditorOptions = useMemo(
        () => ({
            items: TAX_SELECT_OPTIONS.baseCalculation,
            valueExpr: "id",
            displayExpr: "name",
            searchEnabled: !isView,
            readOnly: isView,
            stylingMode: "filled" as const,
            placeholder: "Seleccione base de cálculo...",
            dropDownOptions: { wrapperAttr: { class: "popup-menu-container" } },
        }),
        [isView]
    );

    const taxScopeEditorOptions = useMemo(
        () => ({
            items: TAX_SELECT_OPTIONS.taxScope,
            valueExpr: "id",
            displayExpr: "name",
            searchEnabled: !isView,
            readOnly: isView,
            stylingMode: "filled" as const,
            placeholder: "Seleccione ámbito...",
            dropDownOptions: { wrapperAttr: { class: "popup-menu-container" } },
        }),
        [isView]
    );

    return (
        <FormSectionCard
            title="Parámetros de cálculo"
            colSpan={1}
            bodyColCount={2}
            spaced
        >
            <Item
                dataField="rateStorage"
                editorType="dxSelectBox"
                isRequired={!isView}
                label={TAX_FIELD_LABELS.rateStorage}
                editorOptions={rateStorageEditorOptions}
            />
            <Item
                dataField="nominalBasis"
                editorType="dxSelectBox"
                isRequired={!isView}
                label={TAX_FIELD_LABELS.nominalBasis}
                editorOptions={nominalBasisEditorOptions}
            />
            <Item
                dataField="baseCalculation"
                editorType="dxSelectBox"
                isRequired={!isView}
                label={TAX_FIELD_LABELS.baseCalculation}
                editorOptions={baseCalculationEditorOptions}
            />
            <Item
                dataField="taxScope"
                editorType="dxSelectBox"
                isRequired={!isView}
                label={TAX_FIELD_LABELS.taxScope}
                editorOptions={taxScopeEditorOptions}
            />
        </FormSectionCard>
    );
};

export default React.memo(TaxCalculationSection);
