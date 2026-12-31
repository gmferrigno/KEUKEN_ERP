"use client";

import { FormSectionCard } from "@repo/devextreme";
import { Item } from "devextreme-react/form";
import React, { useMemo } from "react";
import { ADDRESS_FIELD_LABELS, ADDRESS_TYPES } from "./constants";
import type { AddressFormSectionShared } from "./types";

export type AddressGeneralSectionProps = AddressFormSectionShared & {
    isEdit: boolean;
    embedded: boolean;
    lockCustomer: boolean;
    customersDataSource: any;
    onCustomerChanged: (customerId: string | null) => void;
    onTypesChanged: (types: string[]) => void;
};

/**
 * Nested config de dxForm: debe devolver FormSectionCard/Item (no wrappers React
 * con estado propio) para que validate() y formData sigan trackeando los campos.
 */
const AddressGeneralSection = ({
    isView,
    isEdit,
    embedded,
    lockCustomer,
    formRef,
    customersDataSource,
    onCustomerChanged,
    onTypesChanged,
}: AddressGeneralSectionProps) => {
    const customerEditorOptions = useMemo(
        () => ({
            dataSource: customersDataSource,
            valueExpr: "id",
            displayExpr: "label",
            searchEnabled: !isView,
            disabled: isEdit || lockCustomer,
            readOnly: isView,
            placeholder: "Seleccione un cliente...",
            stylingMode: "filled" as const,
            onValueChanged: (e: any) => {
                if (isView || !e.event) return;
                formRef.current?.instance().updateData("deliveryAddressId", null);
                onCustomerChanged(e.value ?? null);
            },
        }),
        [customersDataSource, formRef, isEdit, isView, lockCustomer, onCustomerChanged]
    );

    const nameEditorOptions = useMemo(
        () => ({
            stylingMode: "filled" as const,
            readOnly: isView,
            placeholder: "Nombre de la dirección...",
        }),
        [isView]
    );

    const codeEditorOptions = useMemo(
        () => ({
            stylingMode: "filled" as const,
            readOnly: isView,
            placeholder: "Código PDV...",
        }),
        [isView]
    );

    const typeEditorOptions = useMemo(
        () => ({
            dataSource: ADDRESS_TYPES,
            valueExpr: "id",
            displayExpr: "label",
            showSelectionControls: !isView,
            searchEnabled: false,
            readOnly: isView,
            stylingMode: "filled" as const,
            placeholder: "Seleccione tipos...",
            onValueChanged: (e: any) => {
                if (isView) return;
                onTypesChanged(Array.isArray(e.value) ? e.value : []);
            },
        }),
        [isView, onTypesChanged]
    );

    const activeEditorOptions = useMemo(
        () => ({ readOnly: isView }),
        [isView]
    );

    return (
        <FormSectionCard title="Información general" colSpan={1} bodyColCount={2}>
            <Item
                dataField="customerId"
                editorType="dxSelectBox"
                isRequired={!isView}
                colSpan={2}
                visible={!embedded}
                label={ADDRESS_FIELD_LABELS.customerId}
                editorOptions={customerEditorOptions}
            />
            <Item
                dataField="name"
                editorType="dxTextBox"
                isRequired={!isView}
                label={ADDRESS_FIELD_LABELS.name}
                editorOptions={nameEditorOptions}
            />
            <Item
                dataField="code"
                editorType="dxTextBox"
                label={ADDRESS_FIELD_LABELS.code}
                editorOptions={codeEditorOptions}
            />
            <Item
                dataField="type"
                editorType="dxTagBox"
                isRequired={!isView}
                colSpan={2}
                label={ADDRESS_FIELD_LABELS.type}
                editorOptions={typeEditorOptions}
            />
            <Item
                dataField="active"
                editorType="dxCheckBox"
                label={ADDRESS_FIELD_LABELS.active}
                editorOptions={activeEditorOptions}
            />
        </FormSectionCard>
    );
};

export default React.memo(AddressGeneralSection);
