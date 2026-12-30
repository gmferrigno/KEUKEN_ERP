"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Button, SelectBox } from "@repo/devextreme";
import { TextBox } from "devextreme-react/text-box";
import { CheckBox } from "devextreme-react/check-box";
import notify from "devextreme/ui/notify";
import { useAuth } from "@repo/auth";
import {
    IFSupplierAddress,
    IFSupplierAddressCreate,
    IFCountry,
    IFState,
    IFCitie,
} from "@repo/api-contracts/erp";
import { supplierAddressesService } from "@repo/erp-services/partners/supplierAddresses.service";
import { countriesService } from "@repo/erp-services/location_services/countries.service";
import { statesService } from "@repo/erp-services/location_services/states.service";
import { citiesService } from "@repo/erp-services/location_services/cities.service";

interface ProviderAddressesPanelProps {
    supplierId: string;
    canModify: boolean;
}

type TAddressDraft = {
    street: string;
    zip: string;
    countryIsoCode: string;
    stateCode: string;
    cityId: string;
    cityCode: string;
    active: boolean;
};

const emptyDraft = (): TAddressDraft => ({
    street: "",
    zip: "",
    countryIsoCode: "AR",
    stateCode: "",
    cityId: "",
    cityCode: "",
    active: true,
});

/** ABM de direcciones del proveedor (city_id / city_code). */
export default function ProviderAddressesPanel({
    supplierId,
    canModify,
}: ProviderAddressesPanelProps) {
    const { token, currentCompany } = useAuth();
    const [addresses, setAddresses] = useState<IFSupplierAddress[]>([]);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [isCreating, setIsCreating] = useState(false);
    const [draft, setDraft] = useState<TAddressDraft>(emptyDraft);
    const [pendingStateId, setPendingStateId] = useState<string | null>(null);

    const [countries, setCountries] = useState<IFCountry[]>([]);
    const [states, setStates] = useState<IFState[]>([]);
    const [cities, setCities] = useState<IFCitie[]>([]);

    const loadAddresses = useCallback(async () => {
        if (!token || !supplierId) return;
        setLoading(true);
        try {
            const res = await supplierAddressesService.getBySupplier(
                supplierId,
                token,
                currentCompany?.id
            );
            setAddresses(res.items || []);
        } catch (error) {
            notify(
                error instanceof Error
                    ? error.message
                    : "No se pudieron cargar las direcciones",
                "error",
                3500
            );
            setAddresses([]);
        } finally {
            setLoading(false);
        }
    }, [token, supplierId, currentCompany?.id]);

    useEffect(() => {
        void loadAddresses();
    }, [loadAddresses]);

    useEffect(() => {
        if (!token) return;
        countriesService
            .getAll(token)
            .then((res) => setCountries(res.items || []))
            .catch(() => setCountries([]));
    }, [token]);

    useEffect(() => {
        if (!token || !draft.countryIsoCode) {
            setStates([]);
            return;
        }
        statesService
            .getAll(token, draft.countryIsoCode)
            .then((res) => setStates(res.items || []))
            .catch(() => setStates([]));
    }, [token, draft.countryIsoCode]);

    const selectedStateId = useMemo(
        () => states.find((s) => s.code === draft.stateCode)?.id,
        [states, draft.stateCode]
    );

    useEffect(() => {
        if (!token || !selectedStateId) {
            setCities([]);
            return;
        }
        citiesService
            .getAll(token, selectedStateId)
            .then((res) => setCities(res.items || []))
            .catch(() => setCities([]));
    }, [token, selectedStateId]);

    useEffect(() => {
        if (!pendingStateId || !states.length) return;
        const st = states.find((s) => s.id === pendingStateId);
        if (!st) return;
        setDraft((d) => ({ ...d, stateCode: st.code }));
        setPendingStateId(null);
    }, [pendingStateId, states]);

    useEffect(() => {
        if (!draft.stateCode || !cities.length || draft.cityId) return;
        if (!draft.cityCode) return;
        const match = cities.find(
            (c) =>
                c.code === draft.cityCode ||
                c.name?.toLowerCase() === draft.cityCode.toLowerCase()
        );
        if (match) {
            setDraft((d) => ({
                ...d,
                cityId: match.id,
                cityCode: match.code || d.cityCode,
            }));
        }
    }, [cities, draft.stateCode, draft.cityCode, draft.cityId]);

    const startCreate = () => {
        setEditingId(null);
        setIsCreating(true);
        setPendingStateId(null);
        setDraft(emptyDraft());
    };

    const startEdit = (row: IFSupplierAddress) => {
        setIsCreating(false);
        setEditingId(row.id);
        const country = countries.find((c) => c.id === row.countryId);
        setDraft({
            street: row.street || "",
            zip: row.zip || "",
            countryIsoCode: country?.code || "AR",
            stateCode: "",
            cityId: "",
            cityCode: row.city || "",
            active: row.active !== false,
        });
        setPendingStateId(row.stateId || null);
    };

    const cancelForm = () => {
        setIsCreating(false);
        setEditingId(null);
        setPendingStateId(null);
        setDraft(emptyDraft());
    };

    const handleSave = async () => {
        if (!token || !canModify || !draft.street.trim()) {
            notify("La calle es obligatoria", "warning", 2500);
            return;
        }
        setSaving(true);
        try {
            const payload: IFSupplierAddressCreate = {
                street: draft.street.trim(),
                zip: draft.zip.trim() || null,
                countryIsoCode: draft.countryIsoCode || null,
                stateCode: draft.stateCode || null,
                cityId: draft.cityId || null,
                cityCode: draft.cityCode || null,
                active: draft.active,
            };
            if (editingId) {
                await supplierAddressesService.update(
                    supplierId,
                    editingId,
                    payload,
                    token,
                    currentCompany?.id
                );
                notify("Dirección actualizada", "success", 2500);
            } else {
                await supplierAddressesService.create(
                    supplierId,
                    payload,
                    token,
                    currentCompany?.id
                );
                notify("Dirección creada", "success", 2500);
            }
            cancelForm();
            await loadAddresses();
        } catch (error) {
            notify(
                error instanceof Error
                    ? error.message
                    : "No se pudo guardar la dirección",
                "error",
                3500
            );
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (row: IFSupplierAddress) => {
        if (!token || !canModify) return;
        try {
            await supplierAddressesService.delete(
                supplierId,
                row.id,
                token,
                currentCompany?.id
            );
            notify("Dirección eliminada", "success", 2500);
            await loadAddresses();
        } catch (error) {
            notify(
                error instanceof Error
                    ? error.message
                    : "No se pudo eliminar la dirección",
                "error",
                3500
            );
        }
    };

    const handleRestore = async (row: IFSupplierAddress) => {
        if (!token || !canModify) return;
        try {
            await supplierAddressesService.restore(
                supplierId,
                row.id,
                token,
                currentCompany?.id
            );
            notify("Dirección restaurada", "success", 2500);
            await loadAddresses();
        } catch (error) {
            notify(
                error instanceof Error
                    ? error.message
                    : "No se pudo restaurar la dirección",
                "error",
                3500
            );
        }
    };

    const showForm = isCreating || Boolean(editingId);

    return (
        <div className="flex flex-col gap-3 min-h-0 h-full p-1">
            <div className="flex justify-between items-center shrink-0">
                <p className="text-sm text-main/70 m-0">
                    {loading
                        ? "Cargando direcciones..."
                        : `${addresses.length} dirección(es)`}
                </p>
                {canModify && !showForm && (
                    <Button
                        text="Nueva dirección"
                        stylingMode="outlined"
                        onClick={startCreate}
                    />
                )}
            </div>

            {showForm && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 rounded-dx border border-main/15 p-2.5 bg-primary-0 shrink-0">
                    <TextBox
                        value={draft.street}
                        onValueChanged={(e) =>
                            setDraft((d) => ({
                                ...d,
                                street: String(e.value ?? ""),
                            }))
                        }
                        placeholder="Calle y número *"
                        stylingMode="filled"
                        className="!rounded-dx md:col-span-2"
                    />
                    <SelectBox
                        dataSource={countries}
                        valueExpr="code"
                        displayExpr="name"
                        value={draft.countryIsoCode}
                        onValueChanged={(e) => {
                            if (!e.event) return;
                            setDraft((d) => ({
                                ...d,
                                countryIsoCode: e.value || "AR",
                                stateCode: "",
                                cityId: "",
                                cityCode: "",
                            }));
                        }}
                        placeholder={
                            countries.length
                                ? "País"
                                : "Cargando opciones..."
                        }
                        disabled={!countries.length}
                        searchEnabled
                        showClearButton={false}
                        width="100%"
                    />
                    <SelectBox
                        dataSource={states}
                        valueExpr="code"
                        displayExpr="name"
                        value={draft.stateCode || null}
                        onValueChanged={(e) => {
                            if (!e.event) return;
                            setDraft((d) => ({
                                ...d,
                                stateCode: e.value || "",
                                cityId: "",
                                cityCode: "",
                            }));
                        }}
                        placeholder={
                            !draft.countryIsoCode
                                ? "Elegí país primero"
                                : states.length
                                  ? "Provincia"
                                  : "Cargando opciones..."
                        }
                        disabled={!draft.countryIsoCode || !states.length}
                        searchEnabled
                        showClearButton
                        width="100%"
                    />
                    <SelectBox
                        dataSource={cities}
                        valueExpr="id"
                        displayExpr={(item: IFCitie) =>
                            item
                                ? `${item.name}${item.code ? ` (${item.code})` : ""}`
                                : ""
                        }
                        value={draft.cityId || null}
                        onValueChanged={(e) => {
                            if (!e.event) return;
                            const city = cities.find((c) => c.id === e.value);
                            setDraft((d) => ({
                                ...d,
                                cityId: e.value || "",
                                cityCode: city?.code || "",
                            }));
                        }}
                        placeholder={
                            !selectedStateId
                                ? "Elegí provincia primero"
                                : cities.length
                                  ? "Localidad (city_id)"
                                  : "Cargando opciones..."
                        }
                        disabled={!selectedStateId || !cities.length}
                        searchEnabled
                        showClearButton
                        width="100%"
                    />
                    <TextBox
                        value={draft.zip}
                        onValueChanged={(e) =>
                            setDraft((d) => ({
                                ...d,
                                zip: String(e.value ?? ""),
                            }))
                        }
                        placeholder="Código postal"
                        stylingMode="filled"
                        className="!rounded-dx"
                    />
                    <div className="flex items-center">
                        <CheckBox
                            text="Activa"
                            value={draft.active}
                            onValueChanged={(e) =>
                                setDraft((d) => ({
                                    ...d,
                                    active: Boolean(e.value),
                                }))
                            }
                        />
                    </div>
                    <div className="md:col-span-2 flex justify-end gap-2">
                        <Button
                            text="Cancelar"
                            stylingMode="outlined"
                            disabled={saving}
                            onClick={cancelForm}
                        />
                        <Button
                            text={saving ? "Guardando..." : "Guardar"}
                            type="default"
                            stylingMode="contained"
                            className="!bg-focus-300 !text-variant"
                            disabled={saving}
                            onClick={() => void handleSave()}
                        />
                    </div>
                </div>
            )}

            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar flex flex-col gap-0 border border-variant/20 rounded-dx">
                {addresses.map((row, index) => {
                    const inactive = row.active === false;
                    return (
                        <div
                            key={row.id}
                            className={`flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 border-b border-variant/20 last:border-b-0 ${
                                index % 2 === 0
                                    ? "bg-primary-0"
                                    : "bg-primary-500"
                            } ${inactive ? "opacity-60" : ""}`}
                        >
                            <div className="min-w-0 flex-1">
                                <div className="text-sm text-main truncate">
                                    {row.street || "—"}
                                </div>
                                <div className="text-xs text-main/60 truncate">
                                    {[row.city, row.stateName, row.countryName, row.zip]
                                        .filter(Boolean)
                                        .join(" · ") || "Sin localidad"}
                                    {inactive ? " · Inactiva" : ""}
                                </div>
                            </div>
                            {canModify && (
                                <div className="flex gap-1 shrink-0">
                                    {!inactive && (
                                        <>
                                            <Button
                                                text="Editar"
                                                stylingMode="text"
                                                onClick={() => startEdit(row)}
                                            />
                                            <Button
                                                text="Eliminar"
                                                stylingMode="text"
                                                onClick={() =>
                                                    void handleDelete(row)
                                                }
                                            />
                                        </>
                                    )}
                                    {inactive && (
                                        <Button
                                            text="Restaurar"
                                            stylingMode="text"
                                            onClick={() =>
                                                void handleRestore(row)
                                            }
                                        />
                                    )}
                                </div>
                            )}
                        </div>
                    );
                })}
                {!loading && addresses.length === 0 && (
                    <p className="py-6 text-center text-sm text-main/50 m-0">
                        Sin direcciones
                    </p>
                )}
            </div>
        </div>
    );
}
