"use client";

import { providerService } from "@repo/erp-services/location_services/provider.service";
import { countriesService } from "@repo/erp-services/location_services/countries.service";
import { statesService } from "@repo/erp-services/location_services/states.service";
import { citiesService } from "@repo/erp-services/location_services/cities.service";
import {
    IFCitie,
    IFCountry,
    IFProvider,
    IFProviderCreation,
    IFProviderUpdate,
    IFState,
} from "@repo/api-contracts/erp";
import { useAuth } from "@repo/auth";
import { GenericCardSkeleton } from "@repo/custom-components";
import { Button, FormSectionCard } from "@repo/devextreme";
import Form, { SimpleItem } from "devextreme-react/form";
import { RequiredRule, EmailRule } from "devextreme-react/validator";
import { Popup, Position, ToolbarItem } from "devextreme-react/popup";
import notify from "devextreme/ui/notify";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type ProviderFormMode = "create" | "edit";

interface ProviderCreationModalProps {
    isOpen: boolean;
    onClose: () => void;
    /** Limpieza post-animación (selected row, etc.). */
    onHidden?: () => void;
    onSuccess: () => void;
    initialData?: IFProvider | null;
    mode?: ProviderFormMode;
}

const IVA_CONDITIONS = [
    { id: "Responsable Inscripto", name: "Responsable Inscripto" },
    { id: "Monotributista", name: "Monotributista" },
    { id: "Exento", name: "Exento" },
    { id: "Consumidor Final", name: "Consumidor Final" },
];

/** Labels estables: un objeto nuevo por render hace que dxForm remonte editores. */
const LABELS = {
    name: { text: "Razón Social / Nombre" },
    code: { text: "Código de Proveedor" },
    taxId: { text: "CUIT / Tax ID" },
    email: { text: "Correo Electrónico" },
    countryIsoCode: { text: "País" },
    stateCode: { text: "Provincia / Estado" },
    cityId: { text: "Ciudad" },
    ivaCondition: { text: "Condición de IVA" },
};

const emptyForm = (companyId = ""): IFProviderCreation => ({
    name: "",
    code: "",
    taxId: "",
    companyId,
    email: "",
    countryIsoCode: "AR",
    stateCode: "",
    cityId: "",
    taxData: { ivaCondition: "Responsable Inscripto" },
});

const mapProviderToForm = (
    provider: IFProvider,
    companyId: string
): IFProviderCreation => ({
    name: provider.name || "",
    code: provider.code || "",
    taxId: provider.taxId || "",
    companyId: provider.companyId || companyId,
    email: provider.email || "",
    countryIsoCode: provider.countryIsoCode || "AR",
    stateCode: provider.stateCode || "",
    cityId: provider.cityId || "",
    taxData: { ivaCondition: "Responsable Inscripto" },
});

const ProviderCreationModal = ({
    isOpen,
    onClose,
    onHidden,
    onSuccess,
    initialData,
    mode: modeProp,
}: ProviderCreationModalProps) => {
    const { token, currentCompany } = useAuth();
    const [loading, setLoading] = useState(false);
    const [isHydrated, setIsHydrated] = useState(false);
    const [countries, setCountries] = useState<IFCountry[]>([]);
    const [formData, setFormData] = useState<IFProviderCreation>(() =>
        emptyForm(currentCompany?.id ?? "")
    );
    const formRef = useRef<any>(null);
    // Refs (no useState): setState en cascada remonta el Form con formData viejo.
    const statesRef = useRef<IFState[]>([]);
    const citiesRef = useRef<IFCitie[]>([]);
    const stateEditorRef = useRef<any>(null);
    const cityEditorRef = useRef<any>(null);

    const mode: ProviderFormMode = modeProp ?? (initialData?.id ? "edit" : "create");
    const isEdit = mode === "edit";

    const loadLocationCascade = useCallback(
        async (countryCode?: string | null, stateCode?: string | null) => {
            statesRef.current = [];
            citiesRef.current = [];
            if (!token || !countryCode) return;

            const statesRes = await statesService
                .getAll(token, countryCode)
                .catch(() => ({ items: [] as IFState[] }));
            statesRef.current = statesRes.items || [];

            if (!stateCode) return;
            const state = statesRef.current.find((s) => s.code === stateCode);
            if (!state?.id) return;

            const citiesRes = await citiesService
                .getAll(token, state.id)
                .catch(() => ({ items: [] as IFCitie[] }));
            citiesRef.current = citiesRes.items || [];
        },
        [token]
    );

    useEffect(() => {
        if (!isOpen || !token) {
            setIsHydrated(false);
            return;
        }

        let cancelled = false;

        const hydrate = async () => {
            setIsHydrated(false);
            setLoading(true);
            try {
                const countriesRes = await countriesService.getAll(token);
                if (cancelled) return;
                setCountries(countriesRes.items || []);

                const companyId = currentCompany?.id ?? "";
                const next =
                    isEdit && initialData
                        ? mapProviderToForm(initialData, companyId)
                        : emptyForm(companyId);

                await loadLocationCascade(next.countryIsoCode, next.stateCode);
                if (cancelled) return;

                setFormData(next);
                setIsHydrated(true);
            } catch (error) {
                console.error("Error hydrating provider form:", error);
                notify("No se pudo cargar el formulario", "error", 3500);
                onClose();
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        void hydrate();
        return () => {
            cancelled = true;
        };
    }, [
        isOpen,
        token,
        currentCompany?.id,
        isEdit,
        initialData,
        loadLocationCascade,
        onClose,
    ]);

    useEffect(() => {
        if (!isOpen || !isHydrated) return;
        const frame = requestAnimationFrame(() => {
            stateEditorRef.current?.option("dataSource", statesRef.current);
            stateEditorRef.current?.option(
                "disabled",
                !formData.countryIsoCode
            );
            cityEditorRef.current?.option("dataSource", citiesRef.current);
            cityEditorRef.current?.option("disabled", !formData.stateCode);
        });
        return () => cancelAnimationFrame(frame);
    }, [isOpen, isHydrated, formData.countryIsoCode, formData.stateCode]);

    const handlePopupHidden = useCallback(() => {
        setFormData(emptyForm(currentCompany?.id ?? ""));
        setIsHydrated(false);
        statesRef.current = [];
        citiesRef.current = [];
        formRef.current?.instance()?.resetValues?.();
        onHidden?.();
    }, [currentCompany?.id, onHidden]);

    const countryEditorOptions = useMemo(
        () => ({
            dataSource: countries,
            valueExpr: "code",
            displayExpr: "name",
            placeholder: "Seleccione un país...",
            stylingMode: "filled" as const,
            searchEnabled: true,
            dropDownOptions: { wrapperAttr: { class: "popup-menu-container" } },
            onValueChanged: (e: any) => {
                if (!e.event) return;
                const form = formRef.current?.instance();
                form?.updateData("stateCode", "");
                form?.updateData("cityId", "");
                statesRef.current = [];
                citiesRef.current = [];
                stateEditorRef.current?.option({ dataSource: [], disabled: true });
                cityEditorRef.current?.option({ dataSource: [], disabled: true });
                if (!e.value || !token) return;
                statesService.getAll(token, e.value).then((res) => {
                    statesRef.current = res.items || [];
                    stateEditorRef.current?.option({
                        dataSource: statesRef.current,
                        disabled: false,
                    });
                });
            },
        }),
        [countries, token]
    );

    const stateEditorOptions = useMemo(
        () => ({
            onInitialized: (e: any) => {
                stateEditorRef.current = e.component;
            },
            dataSource: statesRef.current,
            valueExpr: "code",
            displayExpr: "name",
            placeholder: "Seleccione una provincia...",
            stylingMode: "filled" as const,
            searchEnabled: true,
            disabled: !formData.countryIsoCode,
            dropDownOptions: { wrapperAttr: { class: "popup-menu-container" } },
            onValueChanged: (e: any) => {
                if (!e.event) return;
                formRef.current?.instance()?.updateData("cityId", "");
                citiesRef.current = [];
                cityEditorRef.current?.option({ dataSource: [], disabled: true });
                if (!e.value || !token) return;
                const state = statesRef.current.find((s) => s.code === e.value);
                if (!state?.id) return;
                citiesService.getAll(token, state.id).then((res) => {
                    citiesRef.current = res.items || [];
                    cityEditorRef.current?.option({
                        dataSource: citiesRef.current,
                        disabled: false,
                    });
                });
            },
        }),
        [formData.countryIsoCode, token]
    );

    const cityEditorOptions = useMemo(
        () => ({
            onInitialized: (e: any) => {
                cityEditorRef.current = e.component;
            },
            dataSource: citiesRef.current,
            valueExpr: "id",
            displayExpr: "name",
            placeholder: "Seleccione una ciudad...",
            stylingMode: "filled" as const,
            searchEnabled: true,
            disabled: !formData.stateCode,
            dropDownOptions: { wrapperAttr: { class: "popup-menu-container" } },
        }),
        [formData.stateCode]
    );

    const handleSubmit = useCallback(async () => {
        if (!token || loading) return;
        const validation = formRef.current?.instance()?.validate();
        if (!validation?.isValid) {
            notify("Completá los campos requeridos", "warning", 3000);
            return;
        }

        const current: IFProviderCreation = {
            ...formData,
            ...(formRef.current?.instance()?.option("formData") || {}),
        };

        setLoading(true);
        try {
            if (isEdit && initialData?.id) {
                const updateData: IFProviderUpdate = {
                    name: current.name,
                    countryIsoCode: current.countryIsoCode,
                    stateCode: current.stateCode,
                    taxData: current.taxData,
                    cityId: current.cityId,
                    email: current.email,
                    taxId: current.taxId,
                };
                await providerService.update(initialData.id, updateData, token);
                notify("Proveedor actualizado exitosamente", "success", 3000);
            } else {
                await providerService.create(current, token);
                notify("Proveedor creado exitosamente", "success", 3000);
            }
            onSuccess();
            onClose();
        } catch (error: unknown) {
            console.error("Error saving provider:", error);
            notify(
                error instanceof Error && error.message
                    ? error.message
                    : "Error al guardar el proveedor",
                "error",
                3000
            );
        } finally {
            setLoading(false);
        }
    }, [formData, initialData?.id, isEdit, loading, onClose, onSuccess, token]);

    const renderTitle = () => (
        <div className="w-full flex flex-col gap-0.5 min-w-0">
            <span className="font-semibold text-base truncate">
                {isEdit ? "Editar Proveedor" : "Nuevo Proveedor"}
            </span>
            {(initialData?.name || initialData?.code) && (
                <span className="text-[11px] text-main/60 truncate">
                    {[initialData.code, initialData.name].filter(Boolean).join(" · ")}
                </span>
            )}
        </div>
    );

    return (
        <Popup
            visible={isOpen}
            onHiding={onClose}
            onHidden={handlePopupHidden}
            dragEnabled={false}
            hideOnOutsideClick={!loading}
            showCloseButton={!loading}
            showTitle
            titleRender={renderTitle}
            width={720}
            height="auto"
            maxHeight="90vh"
            className="custom-popup"
            deferRendering={false}
            onShown={(e) => {
                e.component.repaint();
            }}
        >
            <Position at="center" my="center" />
            <div className="flex flex-col gap-3 p-2 max-h-[calc(90vh-6rem)] overflow-y-auto custom-scrollbar">
                {!isHydrated ? (
                    <>
                        <GenericCardSkeleton
                            title="Información general"
                            rows={3}
                            className="!border-variant/20"
                            bodyClassName="!border-variant/20"
                        />
                        <GenericCardSkeleton
                            title="Localización y fiscal"
                            rows={3}
                            className="!border-variant/20"
                            bodyClassName="!border-variant/20"
                        />
                    </>
                ) : (
                    <Form
                        ref={formRef}
                        formData={formData}
                        labelLocation="top"
                        showValidationSummary
                        colCount={1}
                    >
                        <FormSectionCard
                            title="Información general"
                            colSpan={1}
                            bodyColCount={2}
                        >
                            <SimpleItem
                                dataField="name"
                                label={LABELS.name}
                                editorType="dxTextBox"
                                colSpan={2}
                                isRequired
                                editorOptions={{
                                    placeholder: "Ej: Distribuidora S.A.",
                                    stylingMode: "filled",
                                }}
                            >
                                <RequiredRule message="El nombre es obligatorio" />
                            </SimpleItem>
                            <SimpleItem
                                dataField="code"
                                label={LABELS.code}
                                editorType="dxTextBox"
                                isRequired
                                editorOptions={{
                                    placeholder: "Ej: PROV-001",
                                    stylingMode: "filled",
                                    readOnly: isEdit,
                                }}
                            >
                                <RequiredRule message="El código es obligatorio" />
                            </SimpleItem>
                            <SimpleItem
                                dataField="taxId"
                                label={LABELS.taxId}
                                editorType="dxTextBox"
                                isRequired
                                editorOptions={{
                                    placeholder: "Ej: 30-XXXXXXXX-X",
                                    stylingMode: "filled",
                                }}
                            >
                                <RequiredRule message="El Tax ID es obligatorio" />
                            </SimpleItem>
                            <SimpleItem
                                dataField="email"
                                label={LABELS.email}
                                colSpan={2}
                                editorType="dxTextBox"
                                isRequired
                                editorOptions={{
                                    placeholder: "ejemplo@correo.com",
                                    stylingMode: "filled",
                                }}
                            >
                                <RequiredRule message="El email es obligatorio" />
                                <EmailRule message="Email inválido" />
                            </SimpleItem>
                        </FormSectionCard>

                        <FormSectionCard
                            title="Localización y fiscal"
                            colSpan={1}
                            bodyColCount={2}
                            spaced
                        >
                            <SimpleItem
                                dataField="countryIsoCode"
                                label={LABELS.countryIsoCode}
                                editorType="dxSelectBox"
                                isRequired
                                editorOptions={countryEditorOptions}
                            >
                                <RequiredRule message="El país es obligatorio" />
                            </SimpleItem>
                            <SimpleItem
                                dataField="stateCode"
                                label={LABELS.stateCode}
                                editorType="dxSelectBox"
                                isRequired
                                editorOptions={stateEditorOptions}
                            >
                                <RequiredRule message="La provincia es obligatoria" />
                            </SimpleItem>
                            <SimpleItem
                                dataField="cityId"
                                label={LABELS.cityId}
                                editorType="dxSelectBox"
                                colSpan={2}
                                isRequired
                                editorOptions={cityEditorOptions}
                            >
                                <RequiredRule message="La ciudad es obligatoria" />
                            </SimpleItem>
                            <SimpleItem
                                dataField="taxData.ivaCondition"
                                label={LABELS.ivaCondition}
                                colSpan={2}
                                editorType="dxSelectBox"
                                isRequired
                                editorOptions={{
                                    dataSource: IVA_CONDITIONS,
                                    valueExpr: "id",
                                    displayExpr: "name",
                                    stylingMode: "filled",
                                    dropDownOptions: {
                                        wrapperAttr: { class: "popup-menu-container" },
                                    },
                                }}
                            >
                                <RequiredRule message="La condición de IVA es obligatoria" />
                            </SimpleItem>
                        </FormSectionCard>
                    </Form>
                )}
            </div>

            <ToolbarItem toolbar="bottom" location="after">
                <Button
                    text="Cancelar"
                    onClick={onClose}
                    disabled={loading || !isHydrated}
                    stylingMode="text"
                    className="!rounded-dx !bg-main/10"
                />
            </ToolbarItem>
            <ToolbarItem toolbar="bottom" location="after">
                <Button
                    type="default"
                    text={loading ? "Guardando…" : isEdit ? "Actualizar" : "Crear"}
                    stylingMode="contained"
                    onClick={() => {
                        void handleSubmit();
                    }}
                    disabled={loading || !isHydrated}
                    className="!bg-focus-300 shadow-lg shadow-black/20 !text-variant"
                />
            </ToolbarItem>
        </Popup>
    );
};

export default ProviderCreationModal;
