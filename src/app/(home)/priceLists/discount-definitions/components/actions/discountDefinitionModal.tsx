"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Popup, Position, ToolbarItem } from "devextreme-react/popup";
import Form, { SimpleItem } from "devextreme-react/form";
import notify from "devextreme/ui/notify";
import { Button } from "@repo/devextreme";
import {
    IFCustomerCluster,
    IFDiscountDefinition,
    IFItemCluster,
} from "@repo/api-contracts/erp";
import { discountDefinitionsService } from "@repo/erp-services/priceLists/discountDefinitions.service";
import { customerClustersService } from "@repo/erp-services/audiences/customerClusters.service";
import { itemClustersService } from "@repo/erp-services/audiences/itemClusters.service";
import { useAuth } from "@/contexts/AuthContext";
import { DISCOUNT_DISPLAY_SCOPE_OPTIONS } from "@/app/lib/constants/priceList.constants";

interface DiscountDefinitionModalProps {
    isOpen: boolean;
    initialData?: IFDiscountDefinition | null;
    onClose: () => void;
    onHidden?: () => void;
    onSuccess: () => void;
}

const emptyDefaults = {
    code: "",
    name: "",
    displayName: "",
    displayScope: "line" as "line" | "footer",
    aggregationGroup: "",
    isCumulative: true,
    exclusionTagsCsv: "",
    audienceCustomerClusterId: null as string | null,
    audienceItemClusterId: null as string | null,
    active: true,
};

/** Modal de alta y edición de definiciones de descuento (commercial:pricelists:write). */
export default function DiscountDefinitionModal({
    isOpen,
    initialData,
    onClose,
    onHidden,
    onSuccess,
}: DiscountDefinitionModalProps) {
    const { token, currentCompany } = useAuth();
    const formRef = useRef<any>(null);
    const isEdit = Boolean(initialData);

    const [formData, setFormData] = useState({ ...emptyDefaults });
    const [customerClusters, setCustomerClusters] = useState<IFCustomerCluster[]>([]);
    const [itemClusters, setItemClusters] = useState<IFItemCluster[]>([]);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!isOpen || !token || !currentCompany?.id) return;
        let cancelled = false;

        Promise.all([
            customerClustersService.getAll(200, 0, token, currentCompany.id, false),
            itemClustersService.getAll(200, 0, token, currentCompany.id, false),
        ])
            .then(([custRes, itemRes]) => {
                if (cancelled) return;
                setCustomerClusters(custRes.items || []);
                setItemClusters(itemRes.items || []);
            })
            .catch(() => {
                if (cancelled) return;
                setCustomerClusters([]);
                setItemClusters([]);
            });

        return () => {
            cancelled = true;
        };
    }, [isOpen, token, currentCompany?.id]);

    useEffect(() => {
        if (!isOpen) return;

        const nextData = initialData
            ? {
                  code: initialData.code,
                  name: initialData.name,
                  displayName: initialData.displayName || "",
                  displayScope: initialData.displayScope || "line",
                  aggregationGroup: initialData.aggregationGroup || "",
                  isCumulative: initialData.isCumulative,
                  exclusionTagsCsv: (initialData.exclusionTags || []).join(", "),
                  audienceCustomerClusterId:
                      initialData.audienceCustomerClusterId || null,
                  audienceItemClusterId: initialData.audienceItemClusterId || null,
                  active: initialData.active,
              }
            : { ...emptyDefaults };

        setFormData(nextData);

        requestAnimationFrame(() => {
            const form = formRef.current?.instance();
            if (!form) return;
            form.reset({ ...nextData });
            form.updateDimensions?.();
        });
    }, [isOpen, initialData]);

    const handleSave = useCallback(async () => {
        if (!token || !currentCompany?.id) return;
        const form = formRef.current?.instance();
        const validation = form?.validate();
        if (validation && !validation.isValid) return;

        const current = (form?.option("formData") || formData) as typeof emptyDefaults;
        const tags = (current.exclusionTagsCsv || "")
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean);

        setSaving(true);
        try {
            const effectiveDisplayName =
                current.displayName.trim() || current.name.trim();
            if (isEdit && initialData) {
                await discountDefinitionsService.update(
                    initialData.id,
                    {
                        name: current.name.trim(),
                        displayName: effectiveDisplayName,
                        displayScope: current.displayScope,
                        aggregationGroup: current.aggregationGroup.trim() || null,
                        isCumulative: Boolean(current.isCumulative),
                        exclusionTags: tags,
                        audienceCustomerClusterId:
                            current.audienceCustomerClusterId || null,
                        audienceItemClusterId: current.audienceItemClusterId || null,
                        active: Boolean(current.active),
                    },
                    token,
                    currentCompany.id
                );
                notify("Definición de descuento actualizada", "success", 2500);
            } else {
                await discountDefinitionsService.create(
                    {
                        code: current.code.trim(),
                        name: current.name.trim(),
                        displayName: effectiveDisplayName,
                        displayScope: current.displayScope,
                        aggregationGroup: current.aggregationGroup.trim() || null,
                        isCumulative: Boolean(current.isCumulative),
                        exclusionTags: tags,
                        audienceCustomerClusterId:
                            current.audienceCustomerClusterId || null,
                        audienceItemClusterId: current.audienceItemClusterId || null,
                    },
                    token,
                    currentCompany.id
                );
                notify("Definición de descuento creada", "success", 2500);
            }
            onSuccess();
            onClose();
        } catch (error: any) {
            console.error("Error saving discount definition:", error);
            notify(
                error instanceof Error && error.message
                    ? error.message
                    : "No se pudo guardar la definición de descuento",
                "error",
                4000
            );
        } finally {
            setSaving(false);
        }
    }, [currentCompany?.id, formData, initialData, isEdit, onClose, onSuccess, token]);

    const formContent = useMemo(
        () => (
            <Form
                ref={formRef}
                formData={formData}
                labelLocation="top"
                colCount={2}
            >
                <SimpleItem
                    dataField="code"
                    label={{ text: "Código" }}
                    editorType="dxTextBox"
                    editorOptions={{
                        stylingMode: "filled",
                        readOnly: isEdit,
                        placeholder: "Ej: DTO_EFECTIVO_5",
                    }}
                    validationRules={[
                        { type: "required", message: "El código es obligatorio" },
                    ]}
                />
                <SimpleItem
                    dataField="name"
                    label={{ text: "Nombre interno" }}
                    editorType="dxTextBox"
                    editorOptions={{
                        stylingMode: "filled",
                        placeholder: "Ej: Descuento pago efectivo 5%",
                    }}
                    validationRules={[
                        { type: "required", message: "El nombre es obligatorio" },
                    ]}
                />
                <SimpleItem
                    dataField="displayName"
                    label={{ text: "Etiqueta impresa en comprobante" }}
                    editorType="dxTextBox"
                    editorOptions={{
                        stylingMode: "filled",
                        placeholder: "Ej: Bonificación comercial",
                    }}
                    validationRules={[
                        { type: "required", message: "La etiqueta es obligatoria" },
                    ]}
                />
                <SimpleItem
                    dataField="displayScope"
                    label={{ text: "Exposición en comprobante" }}
                    editorType="dxSelectBox"
                    editorOptions={{
                        items: DISCOUNT_DISPLAY_SCOPE_OPTIONS,
                        valueExpr: "id",
                        displayExpr: "name",
                        stylingMode: "filled",
                        dropDownOptions: {
                            wrapperAttr: { class: "popup-menu-container" },
                        },
                    }}
                />
                <SimpleItem
                    dataField="aggregationGroup"
                    label={{ text: "Grupo de agregación" }}
                    editorType="dxTextBox"
                    editorOptions={{
                        stylingMode: "filled",
                        placeholder: "Opcional (agrupa líneas con igual clave)",
                    }}
                />
                <SimpleItem
                    dataField="exclusionTagsCsv"
                    label={{ text: "Tags de exclusión (separados por coma)" }}
                    editorType="dxTextBox"
                    editorOptions={{
                        stylingMode: "filled",
                        placeholder: "Ej: promo_verano, black_friday",
                    }}
                />
                <SimpleItem
                    dataField="audienceCustomerClusterId"
                    label={{ text: "Audiencia de clientes (clúster)" }}
                    editorType="dxSelectBox"
                    editorOptions={{
                        items: customerClusters,
                        valueExpr: "id",
                        displayExpr: "name",
                        showClearButton: true,
                        searchEnabled: true,
                        placeholder: "Todos los clientes",
                        stylingMode: "filled",
                        dropDownOptions: {
                            wrapperAttr: { class: "popup-menu-container" },
                        },
                    }}
                />
                <SimpleItem
                    dataField="audienceItemClusterId"
                    label={{ text: "Audiencia de artículos (clúster)" }}
                    editorType="dxSelectBox"
                    editorOptions={{
                        items: itemClusters,
                        valueExpr: "id",
                        displayExpr: "name",
                        showClearButton: true,
                        searchEnabled: true,
                        placeholder: "Todos los artículos",
                        stylingMode: "filled",
                        dropDownOptions: {
                            wrapperAttr: { class: "popup-menu-container" },
                        },
                    }}
                />
                <SimpleItem
                    dataField="isCumulative"
                    label={{ text: "Acumulable con otros descuentos" }}
                    editorType="dxCheckBox"
                />
                {isEdit && (
                    <SimpleItem
                        dataField="active"
                        label={{ text: "Activa" }}
                        editorType="dxCheckBox"
                    />
                )}
            </Form>
        ),
        [customerClusters, formData, isEdit, itemClusters]
    );

    return (
        <Popup
            visible={isOpen}
            onHiding={() => {
                if (!saving) onClose();
            }}
            onHidden={onHidden}
            onShown={(e) => {
                e.component.repaint();
            }}
            dragEnabled={false}
            hideOnOutsideClick={!saving}
            showCloseButton={!saving}
            showTitle={true}
            title={
                isEdit
                    ? "Editar Definición de Descuento"
                    : "Nueva Definición de Descuento"
            }
            width={660}
            height="auto"
            className="rounded-dx"
        >
            <Position at="center" my="center" collision="fit" />
            <div className="p-2 max-h-[75vh] overflow-y-auto custom-scrollbar">
                {formContent}
            </div>

            <ToolbarItem widget="dxButton" toolbar="bottom" location="after">
                <Button
                    text="Cancelar"
                    stylingMode="text"
                    onClick={onClose}
                    disabled={saving}
                />
            </ToolbarItem>
            <ToolbarItem widget="dxButton" toolbar="bottom" location="after">
                <Button
                    text={saving ? "Guardando..." : "Guardar"}
                    type="default"
                    stylingMode="contained"
                    onClick={handleSave}
                    disabled={saving}
                    className="!bg-focus-300 !text-variant"
                />
            </ToolbarItem>
        </Popup>
    );
}
