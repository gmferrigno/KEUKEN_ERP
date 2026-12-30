"use client";

import { IFProvider, IFProviderFull } from "@repo/api-contracts/erp";
import { Popup, Position, ToolbarItem } from "devextreme-react/popup";
import { Button, FormSectionCard } from "@repo/devextreme";
import Form, { SimpleItem } from "devextreme-react/form";
import { providerService } from "@repo/erp-services/location_services/provider.service";
import { useAuth } from "@repo/auth";
import { useCallback, useEffect, useMemo, useState } from "react";
import notify from "devextreme/ui/notify";
import { formatDate } from "@repo/utils";
import {
    GenericCardSkeleton,
    GenericStatusDot,
    GenericTabs,
    type ITabItem,
} from "@repo/custom-components";
import ProviderAddressesPanel from "./providerAddressesPanel";
import ProviderCommercialPanel from "./providerCommercialPanel";

interface ProviderDetailModalProps {
    isOpen: boolean;
    onClose: () => void;
    onHidden?: () => void;
    provider?: IFProvider | null;
    canModify?: boolean;
}

/** Labels estables para el Form read-only de la ficha. */
const LABELS = {
    name: { text: "Razón Social / Nombre" },
    code: { text: "Código" },
    taxId: { text: "CUIT / Tax ID" },
    email: { text: "Correo" },
    country: { text: "País" },
    state: { text: "Provincia / Estado" },
    city: { text: "Ciudad" },
    iva: { text: "Condición de IVA" },
    fiscal: { text: "Posición fiscal" },
    createdAt: { text: "Creado" },
    updatedAt: { text: "Actualizado" },
};

const READONLY = { stylingMode: "filled" as const, readOnly: true };

/** Ficha de proveedor: Datos | Direcciones | Condiciones (GenericTabs folder). */
const ProviderDetailModal = ({
    isOpen,
    onClose,
    onHidden,
    provider,
    canModify = false,
}: ProviderDetailModalProps) => {
    const { token, currentCompany } = useAuth();
    const [loading, setLoading] = useState(false);
    const [fullProvider, setFullProvider] = useState<IFProviderFull | null>(null);
    const [activeTabId, setActiveTabId] = useState("datos");

    useEffect(() => {
        if (!isOpen || !provider?.id || !token) {
            return;
        }

        let cancelled = false;
        setActiveTabId("datos");
        setLoading(true);

        const fetchDetails = async () => {
            try {
                const [full, byId] = await Promise.all([
                    providerService.getFull(
                        provider.id,
                        token,
                        currentCompany?.id
                    ),
                    providerService
                        .getById(provider.id, token, currentCompany?.id)
                        .catch(() => null),
                ]);
                if (cancelled) return;
                setFullProvider({
                    ...full,
                    fiscalPositionId:
                        byId?.fiscalPositionId ?? full.fiscalPositionId ?? null,
                    fiscalPositionCode:
                        byId?.fiscalPositionCode ??
                        full.fiscalPositionCode ??
                        null,
                    fiscalPositionName:
                        byId?.fiscalPositionName ??
                        full.fiscalPositionName ??
                        null,
                });
            } catch (error) {
                if (cancelled) return;
                console.error("Error fetching provider full details", error);
                notify(
                    error instanceof Error && error.message
                        ? error.message
                        : "Error al cargar los detalles del proveedor",
                    "error",
                    3000
                );
                onClose();
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        void fetchDetails();
        return () => {
            cancelled = true;
        };
    }, [isOpen, provider?.id, token, currentCompany?.id, onClose]);

    const handlePopupHidden = useCallback(() => {
        setFullProvider(null);
        setActiveTabId("datos");
        onHidden?.();
    }, [onHidden]);

    const isDeleted = Boolean(provider?.deletedAt || fullProvider?.deletedAt);
    const isActive = fullProvider?.active ?? true;
    const allowEdit = canModify && !isDeleted;
    const supplierId = provider?.id;
    const showLoading = loading || (isOpen && !!provider?.id && !fullProvider);

    const formData = useMemo(() => {
        if (!fullProvider) return null;
        const countryLabel = fullProvider.countryIsoCode
            ? fullProvider.countryIsoCode
            : "—";
        const fiscal =
            fullProvider.fiscalPositionName ||
            fullProvider.fiscalPositionCode ||
            "—";
        return {
            name: fullProvider.name || "—",
            code: fullProvider.code || "—",
            taxId: fullProvider.taxId || "—",
            email: fullProvider.email || "—",
            country: countryLabel,
            state: fullProvider.stateName || fullProvider.stateCode || "—",
            city: fullProvider.cityName || fullProvider.cityCode || "—",
            ivaCondition: fullProvider.taxData?.ivaCondition || "—",
            fiscal,
            createdAt: formatDate(fullProvider.createdAt) || "—",
            updatedAt: formatDate(fullProvider.updatedAt) || "—",
        };
    }, [fullProvider]);

    const datosContent = (
        <div className="flex flex-col gap-3 p-2.5 h-full min-h-0 overflow-y-auto custom-scrollbar">
            {showLoading ? (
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
            ) : !formData ? (
                <p className="text-sm text-main/50 m-0 py-8 text-center">
                    No hay información disponible para este proveedor.
                </p>
            ) : (
                <Form
                    formData={formData}
                    readOnly
                    labelLocation="top"
                    colCount={1}
                    scrollingEnabled={false}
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
                            editorOptions={READONLY}
                        />
                        <SimpleItem
                            dataField="code"
                            label={LABELS.code}
                            editorType="dxTextBox"
                            editorOptions={READONLY}
                        />
                        <SimpleItem
                            dataField="taxId"
                            label={LABELS.taxId}
                            editorType="dxTextBox"
                            editorOptions={READONLY}
                        />
                        <SimpleItem
                            dataField="email"
                            label={LABELS.email}
                            editorType="dxTextBox"
                            colSpan={2}
                            editorOptions={READONLY}
                        />
                    </FormSectionCard>

                    <FormSectionCard
                        title="Localización y fiscal"
                        colSpan={1}
                        bodyColCount={2}
                        spaced
                    >
                        <SimpleItem
                            dataField="country"
                            label={LABELS.country}
                            editorType="dxTextBox"
                            editorOptions={READONLY}
                        />
                        <SimpleItem
                            dataField="state"
                            label={LABELS.state}
                            editorType="dxTextBox"
                            editorOptions={READONLY}
                        />
                        <SimpleItem
                            dataField="city"
                            label={LABELS.city}
                            editorType="dxTextBox"
                            colSpan={2}
                            editorOptions={READONLY}
                        />
                        <SimpleItem
                            dataField="ivaCondition"
                            label={LABELS.iva}
                            editorType="dxTextBox"
                            editorOptions={READONLY}
                        />
                        <SimpleItem
                            dataField="fiscal"
                            label={LABELS.fiscal}
                            editorType="dxTextBox"
                            editorOptions={READONLY}
                        />
                    </FormSectionCard>

                    <FormSectionCard
                        title="Auditoría"
                        colSpan={1}
                        bodyColCount={2}
                        spaced
                    >
                        <SimpleItem
                            dataField="createdAt"
                            label={LABELS.createdAt}
                            editorType="dxTextBox"
                            editorOptions={READONLY}
                        />
                        <SimpleItem
                            dataField="updatedAt"
                            label={LABELS.updatedAt}
                            editorType="dxTextBox"
                            editorOptions={READONLY}
                        />
                    </FormSectionCard>
                </Form>
            )}
        </div>
    );

    const tabs: ITabItem[] = useMemo(
        () => [
            { id: "datos", label: "Datos", content: datosContent },
            {
                id: "direcciones",
                label: "Direcciones",
                content: supplierId ? (
                    <div className="h-full min-h-0 overflow-y-auto custom-scrollbar p-2.5">
                        <ProviderAddressesPanel
                            supplierId={supplierId}
                            canModify={allowEdit}
                        />
                    </div>
                ) : null,
            },
            {
                id: "condiciones",
                label: "Condiciones",
                content: supplierId ? (
                    <div className="h-full min-h-0 overflow-y-auto custom-scrollbar p-2.5">
                        <ProviderCommercialPanel
                            supplierId={supplierId}
                            canModify={allowEdit}
                        />
                    </div>
                ) : null,
            },
        ],
        // datosContent cierra sobre showLoading/formData/allowEdit/supplierId
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [showLoading, formData, supplierId, allowEdit]
    );

    const renderTitle = () => (
        <div className="w-full flex items-center justify-between gap-2 min-w-0">
            <div className="flex flex-col gap-0.5 min-w-0">
                <span className="font-semibold text-base truncate">
                    {fullProvider?.name || provider?.name || "Detalle del proveedor"}
                </span>
                {(fullProvider?.code || provider?.code) && (
                    <span className="text-[11px] text-main/60 truncate">
                        {fullProvider?.code || provider?.code}
                    </span>
                )}
            </div>
            <div className="flex items-center gap-3 shrink-0">
                {fullProvider && (
                    <GenericStatusDot
                        label={isActive ? "Activo" : "Inactivo"}
                        dotColor={isActive ? "bg-emerald-500" : "bg-main/40"}
                    />
                )}
                {isDeleted && (
                    <GenericStatusDot label="Borrado" dotColor="bg-red-500" />
                )}
            </div>
        </div>
    );

    return (
        <Popup
            visible={isOpen}
            onHiding={onClose}
            onHidden={handlePopupHidden}
            dragEnabled={false}
            hideOnOutsideClick
            showCloseButton
            showTitle
            titleRender={renderTitle}
            width={860}
            height="85vh"
            maxHeight="90vh"
            className="custom-popup"
            deferRendering={false}
        >
            <Position at="center" my="center" />
            <div className="p-1.5 h-full min-h-0 flex flex-col font-sans">
                <GenericTabs
                    variant="folder"
                    tabs={tabs}
                    activeTabId={activeTabId}
                    onTabChange={setActiveTabId}
                    keepMounted
                    containerClassName="flex flex-col w-full flex-1 min-h-0"
                    headerClassName="flex items-stretch gap-0 w-full shrink-0 relative z-[1] bg-primary-500/20 border border-main/20 border-b-0 rounded-t-dx"
                    contentClassName="flex-1 min-h-0 overflow-hidden flex flex-col relative bg-primary-500 border border-main/20 rounded-b-dx"
                />
            </div>
            <ToolbarItem toolbar="bottom" location="after">
                <Button
                    text="Cerrar"
                    onClick={onClose}
                    stylingMode="contained"
                    type="normal"
                />
            </ToolbarItem>
        </Popup>
    );
};

export default ProviderDetailModal;
