"use client";

import type {
    IFCommercialPlatform,
    IFOptionItem,
} from "@repo/api-contracts/erp";
import { FormSectionCard } from "@repo/devextreme";
import { Item } from "devextreme-react/form";
import React, { useMemo } from "react";
import { ADDRESS_FIELD_LABELS, needsExternalDeliveryAddress } from "./constants";
import type {
    AddressDeliveryOption,
    AddressEditorRef,
    AddressFormSectionShared,
    AddressListRef,
} from "./types";

export type AddressCommercialSectionProps = AddressFormSectionShared & {
    deliveryAddressEditorRef: AddressEditorRef;
    deliveryAddressesRef: AddressListRef<AddressDeliveryOption>;
    priceListOptions: IFOptionItem[];
    paymentTermOptions: IFOptionItem[];
    commercialPlatformOptions: IFCommercialPlatform[];
};

const optionDisplayExpr = (item: IFOptionItem) =>
    item ? (item.code ? `${item.code} — ${item.label}` : item.label) : "";

const platformDisplayExpr = (item: IFCommercialPlatform) =>
    item ? (item.code ? `${item.code} — ${item.name}` : item.name) : "";

const AddressCommercialSection = ({
    isView,
    formRef,
    deliveryAddressEditorRef,
    deliveryAddressesRef,
    priceListOptions,
    paymentTermOptions,
    commercialPlatformOptions,
}: AddressCommercialSectionProps) => {
    const deliveryEditorOptions = useMemo(
        () => ({
            onInitialized: (e: any) => {
                deliveryAddressEditorRef.current = e.component;
                const types =
                    formRef.current?.instance()?.option("formData")?.type ?? [];
                const needsDelivery = needsExternalDeliveryAddress(types);
                e.component.option({
                    dataSource: deliveryAddressesRef.current,
                    disabled: isView || !needsDelivery,
                    readOnly: isView,
                });
            },
            dataSource: deliveryAddressesRef.current,
            valueExpr: "id",
            displayExpr: "label",
            searchEnabled: !isView,
            showClearButton: !isView,
            stylingMode: "filled" as const,
            placeholder: "Seleccione una dirección de entrega...",
            noDataText: "No hay direcciones de entrega para este cliente",
            // Arranca disabled; syncDeliveryAddressRequirement lo habilita si aplica.
            disabled: true,
            readOnly: isView,
        }),
        [deliveryAddressEditorRef, deliveryAddressesRef, formRef, isView]
    );

    const accountEditorOptions = useMemo(
        () => ({
            stylingMode: "filled" as const,
            readOnly: isView,
            placeholder: "ID de cuenta corriente...",
        }),
        [isView]
    );

    const creditEditorOptions = useMemo(
        () => ({
            stylingMode: "filled" as const,
            readOnly: isView,
            placeholder: "Límite de crédito...",
        }),
        [isView]
    );

    const pricelistEditorOptions = useMemo(
        () => ({
            dataSource: priceListOptions,
            valueExpr: "id",
            displayExpr: optionDisplayExpr,
            searchEnabled: !isView,
            showClearButton: !isView,
            readOnly: isView,
            stylingMode: "filled" as const,
            placeholder: "Seleccione una lista de precios...",
            noDataText: "No hay listas de precios para esta compañía",
        }),
        [isView, priceListOptions]
    );

    const paymentTermEditorOptions = useMemo(
        () => ({
            dataSource: paymentTermOptions,
            valueExpr: "id",
            displayExpr: optionDisplayExpr,
            searchEnabled: !isView,
            showClearButton: !isView,
            readOnly: isView,
            stylingMode: "filled" as const,
            placeholder: "Seleccione una condición de pago...",
            noDataText: "No hay condiciones de pago para esta compañía",
        }),
        [isView, paymentTermOptions]
    );

    const salesChannelEditorOptions = useMemo(
        () => ({
            stylingMode: "filled" as const,
            readOnly: isView,
            placeholder: "ID de canal de venta...",
        }),
        [isView]
    );

    const platformEditorOptions = useMemo(
        () => ({
            dataSource: commercialPlatformOptions,
            valueExpr: "id",
            displayExpr: platformDisplayExpr,
            searchEnabled: !isView,
            showClearButton: !isView,
            readOnly: isView,
            stylingMode: "filled" as const,
            placeholder: "Seleccione una plataforma comercial...",
            noDataText: "No hay plataformas comerciales para esta compañía",
        }),
        [commercialPlatformOptions, isView]
    );

    return (
        <FormSectionCard title="Overrides comerciales" colSpan={1} bodyColCount={2}>
            <Item
                dataField="deliveryAddressId"
                editorType="dxSelectBox"
                colSpan={2}
                isRequired={false}
                label={ADDRESS_FIELD_LABELS.deliveryAddressId}
                helpText={
                    isView
                        ? undefined
                        : "Obligatorio si el tipo incluye Ventas y no Entrega. Solo lista direcciones de entrega del cliente."
                }
                editorOptions={deliveryEditorOptions}
            />
            <Item
                dataField="accountId"
                editorType="dxTextBox"
                label={ADDRESS_FIELD_LABELS.accountId}
                editorOptions={accountEditorOptions}
            />
            <Item
                dataField="creditLimit"
                editorType="dxNumberBox"
                label={ADDRESS_FIELD_LABELS.creditLimit}
                editorOptions={creditEditorOptions}
            />
            <Item
                dataField="pricelistId"
                editorType="dxSelectBox"
                label={ADDRESS_FIELD_LABELS.pricelistId}
                editorOptions={pricelistEditorOptions}
            />
            <Item
                dataField="paymentTermId"
                editorType="dxSelectBox"
                label={ADDRESS_FIELD_LABELS.paymentTermId}
                editorOptions={paymentTermEditorOptions}
            />
            <Item
                dataField="salesChannelId"
                editorType="dxTextBox"
                label={ADDRESS_FIELD_LABELS.salesChannelId}
                editorOptions={salesChannelEditorOptions}
            />
            <Item
                dataField="commercialPlatformId"
                editorType="dxSelectBox"
                colSpan={2}
                label={ADDRESS_FIELD_LABELS.commercialPlatformId}
                editorOptions={platformEditorOptions}
            />
        </FormSectionCard>
    );
};

export default React.memo(AddressCommercialSection);
