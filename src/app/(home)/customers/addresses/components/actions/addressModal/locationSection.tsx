"use client";

import { citiesService } from "@repo/erp-services/location_services/cities.service";
import { statesService } from "@repo/erp-services/location_services/states.service";
import { FormSectionCard } from "@repo/devextreme";
import { Item } from "devextreme-react/form";
import React, { useMemo } from "react";
import { ADDRESS_FIELD_LABELS } from "./constants";
import type {
    AddressEditorRef,
    AddressFormSectionShared,
    AddressListRef,
} from "./types";

export type AddressLocationSectionProps = AddressFormSectionShared & {
    token: string | null | undefined;
    countries: any[];
    hasCountry: boolean;
    hasState: boolean;
    statesRef: AddressListRef<any>;
    citiesRef: AddressListRef<any>;
    stateEditorRef: AddressEditorRef;
    cityEditorRef: AddressEditorRef;
    onCoordsChanged: (coords: { lat: number | null; lng: number | null }) => void;
};

/**
 * Cascada país→provincia→ciudad vía refs (no useState): setState remonta el Form
 * con formData viejo y el SelectBox pierde la selección.
 */
const AddressLocationSection = ({
    isView,
    formRef,
    token,
    countries,
    hasCountry,
    hasState,
    statesRef,
    citiesRef,
    stateEditorRef,
    cityEditorRef,
    onCoordsChanged,
}: AddressLocationSectionProps) => {
    const streetEditorOptions = useMemo(
        () => ({ stylingMode: "filled" as const, readOnly: isView }),
        [isView]
    );

    const countryEditorOptions = useMemo(
        () => ({
            dataSource: countries,
            valueExpr: "id",
            displayExpr: "name",
            searchEnabled: !isView,
            readOnly: isView,
            stylingMode: "filled" as const,
            placeholder: "Seleccione un país...",
            onValueChanged: (e: any) => {
                if (isView || !e.event) return;
                formRef.current?.instance().updateData("stateId", null);
                formRef.current?.instance().updateData("cityId", null);
                statesRef.current = [];
                citiesRef.current = [];
                stateEditorRef.current?.option("dataSource", []);
                stateEditorRef.current?.option("disabled", true);
                cityEditorRef.current?.option("dataSource", []);
                cityEditorRef.current?.option("disabled", true);

                if (!e.value || !token) return;
                const country = countries.find((c) => c.id === e.value);
                if (!country?.code) return;
                statesService.getAll(token, country.code, false, true).then((res) => {
                    statesRef.current = res.items || [];
                    stateEditorRef.current?.option("dataSource", statesRef.current);
                    stateEditorRef.current?.option("disabled", false);
                });
            },
        }),
        [
            citiesRef,
            countries,
            formRef,
            isView,
            stateEditorRef,
            statesRef,
            cityEditorRef,
            token,
        ]
    );

    const stateEditorOptions = useMemo(
        () => ({
            onInitialized: (e: any) => {
                stateEditorRef.current = e.component;
            },
            dataSource: statesRef.current,
            valueExpr: "id",
            displayExpr: "name",
            searchEnabled: !isView,
            readOnly: isView,
            stylingMode: "filled" as const,
            placeholder: "Seleccione una provincia...",
            disabled: isView || !hasCountry,
            onValueChanged: (e: any) => {
                if (isView || !e.event) return;
                formRef.current?.instance().updateData("cityId", null);
                citiesRef.current = [];
                cityEditorRef.current?.option("dataSource", []);
                cityEditorRef.current?.option("disabled", true);
                if (!e.value || !token) return;
                citiesService.getAll(token, e.value, false, true).then((res) => {
                    citiesRef.current = res.items || [];
                    cityEditorRef.current?.option("dataSource", citiesRef.current);
                    cityEditorRef.current?.option("disabled", false);
                });
            },
        }),
        [
            citiesRef,
            cityEditorRef,
            formRef,
            hasCountry,
            isView,
            stateEditorRef,
            statesRef,
            token,
        ]
    );

    const cityEditorOptions = useMemo(
        () => ({
            onInitialized: (e: any) => {
                cityEditorRef.current = e.component;
            },
            dataSource: citiesRef.current,
            valueExpr: "id",
            displayExpr: "name",
            searchEnabled: !isView,
            readOnly: isView,
            stylingMode: "filled" as const,
            placeholder: "Seleccione una ciudad...",
            disabled: isView || !hasState,
        }),
        [citiesRef, cityEditorRef, hasState, isView]
    );

    const zipEditorOptions = useMemo(
        () => ({ stylingMode: "filled" as const, readOnly: isView }),
        [isView]
    );

    const latEditorOptions = useMemo(
        () => ({
            showSpinButtons: false,
            format: "#0.######",
            step: 0,
            stylingMode: "filled" as const,
            readOnly: isView,
            onValueChanged: (e: any) => {
                if (isView || !e.event) return;
                const formLon =
                    formRef.current?.instance()?.option("formData")?.geoLon ?? null;
                onCoordsChanged({ lat: e.value ?? null, lng: formLon });
            },
        }),
        [formRef, isView, onCoordsChanged]
    );

    const lonEditorOptions = useMemo(
        () => ({
            showSpinButtons: false,
            format: "#0.######",
            step: 0,
            stylingMode: "filled" as const,
            readOnly: isView,
            onValueChanged: (e: any) => {
                if (isView || !e.event) return;
                const formLat =
                    formRef.current?.instance()?.option("formData")?.geoLat ?? null;
                onCoordsChanged({ lat: formLat, lng: e.value ?? null });
            },
        }),
        [formRef, isView, onCoordsChanged]
    );

    return (
        <FormSectionCard title="Ubicación" colSpan={1} bodyColCount={2} spaced>
            <Item
                dataField="street"
                editorType="dxTextBox"
                colSpan={2}
                label={ADDRESS_FIELD_LABELS.street}
                editorOptions={streetEditorOptions}
            />
            <Item
                dataField="countryId"
                editorType="dxSelectBox"
                label={ADDRESS_FIELD_LABELS.countryId}
                editorOptions={countryEditorOptions}
            />
            <Item
                dataField="stateId"
                editorType="dxSelectBox"
                label={ADDRESS_FIELD_LABELS.stateId}
                editorOptions={stateEditorOptions}
            />
            <Item
                dataField="cityId"
                editorType="dxSelectBox"
                label={ADDRESS_FIELD_LABELS.cityId}
                editorOptions={cityEditorOptions}
            />
            <Item
                dataField="zip"
                editorType="dxTextBox"
                label={ADDRESS_FIELD_LABELS.zip}
                editorOptions={zipEditorOptions}
            />
            <Item
                dataField="geoLat"
                editorType="dxNumberBox"
                label={ADDRESS_FIELD_LABELS.geoLat}
                editorOptions={latEditorOptions}
            />
            <Item
                dataField="geoLon"
                editorType="dxNumberBox"
                label={ADDRESS_FIELD_LABELS.geoLon}
                editorOptions={lonEditorOptions}
            />
        </FormSectionCard>
    );
};

export default React.memo(AddressLocationSection);
