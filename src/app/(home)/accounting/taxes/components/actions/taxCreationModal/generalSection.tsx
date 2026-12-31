"use client";

import { FormSectionCard } from "@repo/devextreme";
import { Item } from "devextreme-react/form";
import React, { useMemo } from "react";
import { TAX_FIELD_LABELS, TAX_SELECT_OPTIONS } from "./constants";
import type { TaxFormSectionShared } from "./types";

const TaxGeneralSection = ({ isView }: TaxFormSectionShared) => {
    const nameEditorOptions = useMemo(
        () => ({
            stylingMode: "filled" as const,
            readOnly: isView,
            placeholder: "Ej. IVA 21% (Ventas)",
        }),
        [isView]
    );

    const amountTypeEditorOptions = useMemo(
        () => ({
            items: TAX_SELECT_OPTIONS.amountType,
            valueExpr: "id",
            displayExpr: "name",
            searchEnabled: !isView,
            readOnly: isView,
            stylingMode: "filled" as const,
            placeholder: "Seleccione tipo...",
            dropDownOptions: { wrapperAttr: { class: "popup-menu-container" } },
        }),
        [isView]
    );

    const amountEditorOptions = useMemo(
        () => ({
            stylingMode: "filled" as const,
            readOnly: isView,
            placeholder: "Ej. 0.21 para 21%",
            format: "#,##0.####",
            showSpinButtons: false,
        }),
        [isView]
    );

    const useEditorOptions = useMemo(
        () => ({
            items: TAX_SELECT_OPTIONS.typeTaxUse,
            valueExpr: "id",
            displayExpr: "name",
            searchEnabled: !isView,
            readOnly: isView,
            stylingMode: "filled" as const,
            placeholder: "Seleccione uso...",
            dropDownOptions: { wrapperAttr: { class: "popup-menu-container" } },
        }),
        [isView]
    );

    const minAmountEditorOptions = useMemo(
        () => ({
            stylingMode: "filled" as const,
            readOnly: isView,
            min: 0,
            showSpinButtons: false,
            placeholder: "Importe mínimo...",
        }),
        [isView]
    );

    return (
        <FormSectionCard title="Información general" colSpan={1} bodyColCount={2}>
            <Item
                dataField="name"
                editorType="dxTextBox"
                colSpan={2}
                isRequired={!isView}
                label={TAX_FIELD_LABELS.name}
                editorOptions={nameEditorOptions}
            />
            <Item
                dataField="amountType"
                editorType="dxSelectBox"
                isRequired={!isView}
                label={TAX_FIELD_LABELS.amountType}
                editorOptions={amountTypeEditorOptions}
            />
            <Item
                dataField="amount"
                editorType="dxNumberBox"
                isRequired={!isView}
                label={TAX_FIELD_LABELS.amount}
                editorOptions={amountEditorOptions}
            />
            <Item
                dataField="typeTaxUse"
                editorType="dxSelectBox"
                isRequired={!isView}
                label={TAX_FIELD_LABELS.typeTaxUse}
                editorOptions={useEditorOptions}
            />
            <Item
                dataField="minAmount"
                editorType="dxNumberBox"
                isRequired={!isView}
                label={TAX_FIELD_LABELS.minAmount}
                editorOptions={minAmountEditorOptions}
            />
        </FormSectionCard>
    );
};

export default React.memo(TaxGeneralSection);
