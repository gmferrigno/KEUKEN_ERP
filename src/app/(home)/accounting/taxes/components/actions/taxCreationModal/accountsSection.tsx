"use client";

import { FormSectionCard } from "@repo/devextreme";
import { Item } from "devextreme-react/form";
import React, { useMemo } from "react";
import { TAX_FIELD_LABELS } from "./constants";
import type {
    TaxAccountOption,
    TaxAuthoritySchemeOption,
    TaxFormSectionShared,
} from "./types";

export type TaxAccountsSectionProps = TaxFormSectionShared & {
    accounts: TaxAccountOption[];
    schemes: TaxAuthoritySchemeOption[];
};

const TaxAccountsSection = ({
    isView,
    accounts,
    schemes,
}: TaxAccountsSectionProps) => {
    const debitEditorOptions = useMemo(
        () => ({
            dataSource: accounts,
            valueExpr: "id",
            displayExpr: "displayLabel",
            searchEnabled: !isView,
            showClearButton: !isView,
            readOnly: isView,
            stylingMode: "filled" as const,
            placeholder: "Seleccione cuenta de débito...",
            dropDownOptions: { wrapperAttr: { class: "popup-menu-container" } },
        }),
        [accounts, isView]
    );

    const creditEditorOptions = useMemo(
        () => ({
            dataSource: accounts,
            valueExpr: "id",
            displayExpr: "displayLabel",
            searchEnabled: !isView,
            showClearButton: !isView,
            readOnly: isView,
            stylingMode: "filled" as const,
            placeholder: "Seleccione cuenta de crédito...",
            dropDownOptions: { wrapperAttr: { class: "popup-menu-container" } },
        }),
        [accounts, isView]
    );

    const schemeEditorOptions = useMemo(
        () => ({
            dataSource: schemes,
            valueExpr: "id",
            displayExpr: "displayLabel",
            searchEnabled: !isView,
            showClearButton: !isView,
            readOnly: isView,
            stylingMode: "filled" as const,
            placeholder:
                schemes.length === 0
                    ? "Sin esquemas disponibles..."
                    : "Seleccione esquema de autoridad...",
            dropDownOptions: { wrapperAttr: { class: "popup-menu-container" } },
        }),
        [isView, schemes]
    );

    return (
        <FormSectionCard
            title="Cuentas y autoridad"
            colSpan={1}
            bodyColCount={2}
            spaced
        >
            <Item
                dataField="accountDebitId"
                editorType="dxSelectBox"
                label={TAX_FIELD_LABELS.accountDebitId}
                editorOptions={debitEditorOptions}
            />
            <Item
                dataField="accountCreditId"
                editorType="dxSelectBox"
                label={TAX_FIELD_LABELS.accountCreditId}
                editorOptions={creditEditorOptions}
            />
            <Item
                dataField="taxAuthoritySchemeId"
                editorType="dxSelectBox"
                colSpan={2}
                label={TAX_FIELD_LABELS.taxAuthoritySchemeId}
                editorOptions={schemeEditorOptions}
            />
        </FormSectionCard>
    );
};

export default React.memo(TaxAccountsSection);
