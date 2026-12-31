"use client";

import { accountsService } from "@repo/erp-services/accountant/accounts.service";
import { taxesService } from "@repo/erp-services/accountant/taxes.service";
import { localizationService } from "@repo/erp-services/localization.service";
import type { IFTax, IFTaxCreate, IFTaxUpdate } from "@repo/api-contracts/erp";
import { GenericStatusDot } from "@repo/custom-components";
import { Button } from "@repo/devextreme";
import { useAuth } from "@/contexts/AuthContext";
import Form from "devextreme-react/form";
import { Popup, Position, ToolbarItem } from "devextreme-react/popup";
import notify from "devextreme/ui/notify";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import TaxAccountsSection from "./accountsSection";
import TaxCalculationSection from "./calculationSection";
import { emptyTaxForm, mapTaxToForm } from "./constants";
import TaxFormSkeletons from "./formSkeletons";
import TaxGeneralSection from "./generalSection";
import TaxOptionsSection from "./optionsSection";
import type {
    TaxAccountOption,
    TaxAuthoritySchemeOption,
    TaxFormData,
    TaxModalMode,
} from "./types";

export type { TaxModalMode } from "./types";

export interface TaxCreationModalProps {
    isOpen: boolean;
    mode?: TaxModalMode;
    onClose: () => void;
    onHidden?: () => void;
    onSuccess?: () => void;
    initialData?: IFTax | null;
}

/**
 * Modal create/edit/view de impuestos. Catálogos locales (sin store): cuentas +
 * esquemas de autoridad se hidratan al abrir; el Form solo se monta hydrated.
 */
const TaxCreationModal = ({
    isOpen,
    mode: modeProp,
    onClose,
    onHidden,
    onSuccess,
    initialData = null,
}: TaxCreationModalProps) => {
    const { token, currentCompany } = useAuth();
    const formRef = useRef<any>(null);
    const hydrateGenRef = useRef(0);

    const mode: TaxModalMode =
        modeProp ?? (initialData?.id ? "edit" : "create");
    const isView = mode === "view";
    const isEdit = mode === "edit";

    const [isLoading, setIsLoading] = useState(false);
    const [isHydrated, setIsHydrated] = useState(false);
    const [formData, setFormData] = useState<TaxFormData>(emptyTaxForm);
    const [accounts, setAccounts] = useState<TaxAccountOption[]>([]);
    const [schemes, setSchemes] = useState<TaxAuthoritySchemeOption[]>([]);

    const resolveCountryCode = useCallback(() => {
        const company = currentCompany as
            | { countryCode?: string; country_code?: string }
            | null
            | undefined;
        return company?.countryCode || company?.country_code || "AR";
    }, [currentCompany]);

    useEffect(() => {
        if (!isOpen) return;

        const gen = ++hydrateGenRef.current;
        setIsHydrated(false);
        setFormData(initialData ? mapTaxToForm(initialData) : emptyTaxForm());

        const hydrate = async () => {
            if (!token || !currentCompany?.id) {
                if (hydrateGenRef.current === gen) {
                    setAccounts([]);
                    setSchemes([]);
                    setIsHydrated(true);
                }
                return;
            }

            try {
                const [accountsRes, schemesRes] = await Promise.all([
                    accountsService.getAll(token, currentCompany.id, {
                        limit: 500,
                    }),
                    localizationService.getTaxAuthoritySchemes(
                        resolveCountryCode(),
                        token
                    ),
                ]);

                if (hydrateGenRef.current !== gen) return;

                setAccounts(
                    (accountsRes.items || []).map((acc) => ({
                        id: acc.id,
                        displayLabel: `${acc.code} - ${acc.name}`,
                    }))
                );
                setSchemes(
                    (schemesRes || []).map((tas) => ({
                        id: tas.id,
                        displayLabel: `${tas.localName} (${tas.authorityCode} - ${tas.schemeCode})`,
                    }))
                );
            } catch (error) {
                console.error("Error hydrating tax modal catalogs:", error);
                if (hydrateGenRef.current !== gen) return;
                setAccounts([]);
                setSchemes([]);
                notify(
                    error instanceof Error
                        ? error.message
                        : "Error al cargar catálogos del impuesto",
                    "error",
                    3000
                );
            } finally {
                if (hydrateGenRef.current === gen) {
                    setIsHydrated(true);
                }
            }
        };

        void hydrate();
    }, [isOpen, initialData?.id, token, currentCompany?.id, resolveCountryCode]);

    const handlePopupHidden = useCallback(() => {
        hydrateGenRef.current += 1;
        setIsLoading(false);
        setIsHydrated(false);
        setFormData(emptyTaxForm());
        setAccounts([]);
        setSchemes([]);
        formRef.current?.instance()?.resetValues?.();
        onHidden?.();
    }, [onHidden]);

    const buildPayload = (data: TaxFormData): IFTaxCreate => ({
        name: data.name?.trim() || "",
        amount: Number(data.amount) || 0,
        amountType: data.amountType,
        rateStorage: data.rateStorage,
        nominalBasis: data.nominalBasis,
        baseCalculation: data.baseCalculation,
        taxScope: data.taxScope,
        typeTaxUse: data.typeTaxUse,
        isVariable: Boolean(data.isVariable),
        isInternalTax: Boolean(data.isInternalTax),
        minAmount: Number(data.minAmount) || 0,
        accountDebitId: data.accountDebitId || null,
        accountCreditId: data.accountCreditId || null,
        taxAuthoritySchemeId: data.taxAuthoritySchemeId || null,
        countryTaxSchemeId: data.countryTaxSchemeId ?? null,
        active: data.active ?? true,
    });

    const handleSave = useCallback(async () => {
        if (isView || isLoading || !isHydrated) return;

        const form = formRef.current?.instance();
        const validation = form?.validate();
        if (!validation?.isValid) return;

        if (!token || !currentCompany?.id) {
            notify("Compañía o sesión no disponible", "error", 3000);
            return;
        }

        const current = (form?.option("formData") || formData) as TaxFormData;
        const payload = buildPayload(current);
        if (!payload.name) {
            notify("El nombre es obligatorio", "error", 3000);
            return;
        }

        setIsLoading(true);
        try {
            if (isEdit && initialData?.id) {
                const updatePayload: IFTaxUpdate = payload;
                await taxesService.update(
                    initialData.id,
                    updatePayload,
                    token,
                    currentCompany.id
                );
                notify("Impuesto actualizado exitosamente", "success", 3000);
            } else {
                await taxesService.create(payload, token, currentCompany.id);
                notify("Impuesto creado exitosamente", "success", 3000);
            }
            onSuccess?.();
            onClose();
        } catch (error) {
            console.error("Error saving tax:", error);
            notify(
                error instanceof Error
                    ? error.message
                    : "Error al guardar el impuesto",
                "error",
                3000
            );
        } finally {
            setIsLoading(false);
        }
    }, [
        currentCompany?.id,
        formData,
        initialData?.id,
        isEdit,
        isHydrated,
        isLoading,
        isView,
        onClose,
        onSuccess,
        token,
    ]);

    const titleNode = useMemo(() => {
        const title =
            mode === "view"
                ? initialData?.name || "Detalle del impuesto"
                : mode === "edit"
                  ? "Editar impuesto"
                  : "Nuevo impuesto";

        return (
            <div className="w-full flex items-center justify-between gap-2 min-w-0">
                <span className="font-semibold text-base truncate">{title}</span>
                {(isEdit || isView) && initialData && (
                    <GenericStatusDot
                        label={initialData.active ? "Activo" : "Inactivo"}
                        dotColor={
                            initialData.active ? "bg-emerald-500" : "bg-main/40"
                        }
                    />
                )}
            </div>
        );
    }, [initialData, isEdit, isView, mode]);

    const formContent = (
        <div className="flex flex-col gap-3 p-2 h-full overflow-y-auto custom-scrollbar">
            {!isHydrated ? (
                <TaxFormSkeletons />
            ) : (
                <Form
                    ref={formRef}
                    formData={formData}
                    readOnly={isView}
                    labelLocation="top"
                    showColonAfterLabel={false}
                    showValidationSummary={!isView}
                    colCount={1}
                >
                    <TaxGeneralSection isView={isView} formRef={formRef} />
                    <TaxCalculationSection isView={isView} formRef={formRef} />
                    <TaxAccountsSection
                        isView={isView}
                        formRef={formRef}
                        accounts={accounts}
                        schemes={schemes}
                    />
                    <TaxOptionsSection
                        isView={isView}
                        formRef={formRef}
                        formData={formData}
                    />
                </Form>
            )}
        </div>
    );

    return (
        <Popup
            visible={isOpen}
            onHiding={onClose}
            onHidden={handlePopupHidden}
            dragEnabled={false}
            hideOnOutsideClick={true}
            showCloseButton={true}
            showTitle={true}
            titleRender={() => titleNode}
            width={720}
            height={isView ? "auto" : 620}
            maxHeight="90vh"
            className="custom-popup"
            deferRendering={false}
            onShown={(e) => {
                e.component.repaint();
            }}
        >
            <Position at="center" my="center" />
            {formContent}
            <ToolbarItem toolbar="bottom" location="after">
                <Button
                    text={isView ? "Cerrar" : "Cancelar"}
                    onClick={onClose}
                    disabled={isLoading || (!isView && !isHydrated)}
                    stylingMode={isView ? "contained" : "text"}
                    type="normal"
                    className={isView ? undefined : "!rounded-dx !bg-main/10"}
                />
            </ToolbarItem>
            {!isView && (
                <ToolbarItem toolbar="bottom" location="after">
                    <Button
                        type="default"
                        text={isLoading ? "Guardando..." : "Guardar"}
                        stylingMode="contained"
                        onClick={() => {
                            void handleSave();
                        }}
                        disabled={isLoading || !isHydrated}
                        className="!bg-focus-300 shadow-lg shadow-black/20 !text-variant"
                    />
                </ToolbarItem>
            )}
        </Popup>
    );
};

export default TaxCreationModal;
