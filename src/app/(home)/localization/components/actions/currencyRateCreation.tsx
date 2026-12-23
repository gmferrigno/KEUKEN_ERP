"use client";

import { currencyRatesService } from "@repo/erp-services/payments_services/currencyRates.service";
import type { IFCurrency, IFCurrencyRate, IFCurrencyRateUpsert } from "@repo/api-contracts/erp";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from '@repo/devextreme';
import Form, { GroupItem, SimpleItem } from "devextreme-react/form";
import { Popup, Position, ToolbarItem } from "devextreme-react/popup";
import notify from "devextreme/ui/notify";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

interface CurrencyRateModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
    onHidden?: () => void;
    currencies: IFCurrency[];
    initialData?: IFCurrencyRate | null;
}

const todayIso = () => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

/**
 * Alta/edición de tasa vía PUT upsert: (moneda, fecha) es la clave, por eso al editar
 * solo se modifica el valor. La moneda base de la compañía se excluye (su tasa es siempre 1).
 */
const CurrencyRateCreationModal = ({ isOpen, onClose, onSuccess, onHidden, currencies, initialData }: CurrencyRateModalProps) => {
    const [loading, setLoading] = useState(false);
    const formRef = useRef<any>(null);
    const { token, currentCompany } = useAuth();
    const isEditing = !!initialData;

    const [formData, setFormData] = useState<IFCurrencyRateUpsert>({ currencyId: "", rateDate: todayIso(), rate: 0 });

    useEffect(() => {
        if (!isOpen) return;
        const nextData: IFCurrencyRateUpsert = initialData
            ? { currencyId: initialData.currencyId, rateDate: initialData.rateDate, rate: initialData.rate }
            : { currencyId: "", rateDate: todayIso(), rate: 0 };

        setFormData(nextData);
        setTimeout(() => {
            const formInstance = formRef.current?.instance();
            if (formInstance) {
                formInstance.option("formData", nextData);
                if (typeof formInstance.reset === 'function') {
                    formInstance.reset();
                }
                formInstance.option("formData", nextData);
            }
        }, 0);
    }, [isOpen, initialData]);

    const handleHidden = useCallback(() => {
        setLoading(false);
        onHidden?.();
    }, [onHidden]);

    const currencyOptions = useMemo(() => currencies
        .filter((c) => c.active && (isEditing || c.id !== currentCompany?.currencyId))
        .map((c) => ({ id: c.id, label: c.symbol ? `${c.isoCode} - ${c.name} (${c.symbol})` : `${c.isoCode} - ${c.name}` })),
        [currencies, currentCompany?.currencyId, isEditing]);

    const rateLabel = useMemo(() => {
        const base = currencies.find((c) => c.id === currentCompany?.currencyId);
        return base ? `Valor en ${base.isoCode} por 1 unidad` : "Tipo de cambio";
    }, [currencies, currentCompany?.currencyId]);

    const handleSubmit = useCallback(async () => {
        const formInstance = formRef.current?.instance();
        const result = formInstance?.validate();
        if (!result?.isValid || !currentCompany) return;

        const current = formInstance?.option("formData") || formData;

        setLoading(true);
        try {
            await currencyRatesService.upsert(
                { currencyId: current.currencyId, rateDate: current.rateDate, rate: Number(current.rate) },
                token,
                currentCompany.id
            );
            notify(isEditing ? "Tipo de cambio actualizado exitosamente" : "Tipo de cambio guardado exitosamente", "success", 3000);
            onSuccess();
            onClose();
        } catch (error: any) {
            console.error("Error saving currency rate:", error);
            const errorMessage = error instanceof Error && error.message
                ? error.message
                : "Error al guardar el tipo de cambio";
            notify(errorMessage, "error", 3000);
        } finally {
            setLoading(false);
        }
    }, [formData, isEditing, onClose, onSuccess, token, currentCompany]);

    const formContent = useMemo(() => (
        <Form
            ref={formRef}
            formData={formData}
            labelLocation="top"
        >
            <GroupItem colCount={2}>
                <SimpleItem
                    dataField="currencyId"
                    label={{ text: "Moneda" }}
                    editorType="dxSelectBox"
                    colSpan={2}
                    editorOptions={{
                        items: currencyOptions,
                        valueExpr: "id",
                        displayExpr: "label",
                        placeholder: "Seleccione una moneda...",
                        searchEnabled: true,
                        stylingMode: 'filled',
                        disabled: isEditing,
                        dropDownOptions: { wrapperAttr: { class: 'popup-menu-container' } },
                    }}
                    validationRules={[{ type: 'required', message: "La moneda es obligatoria" }]}
                />
                <SimpleItem
                    dataField="rateDate"
                    label={{ text: "Fecha" }}
                    editorType="dxDateBox"
                    editorOptions={{
                        type: "date",
                        displayFormat: "dd/MM/yyyy",
                        dateSerializationFormat: "yyyy-MM-dd",
                        stylingMode: 'filled',
                        disabled: isEditing,
                    }}
                    validationRules={[{ type: 'required', message: "La fecha es obligatoria" }]}
                />
                <SimpleItem
                    dataField="rate"
                    label={{ text: rateLabel }}
                    editorType="dxNumberBox"
                    editorOptions={{
                        min: 0,
                        format: "#,##0.####",
                        valueChangeEvent: "keyup",
                        stylingMode: 'filled',
                    }}
                    validationRules={[
                        { type: 'required', message: "El tipo de cambio es obligatorio" },
                        {
                            type: 'custom',
                            validationCallback: (e: any) => Number(e.value) > 0,
                            message: "El tipo de cambio debe ser mayor a 0",
                        },
                    ]}
                />
            </GroupItem>
        </Form>
    ), [formData, currencyOptions, isEditing, rateLabel]);

    return (
        <Popup
            visible={isOpen}
            onHiding={onClose}
            onHidden={handleHidden}
            dragEnabled={false}
            hideOnOutsideClick={true}
            showCloseButton={true}
            showTitle={true}
            title={isEditing ? "Editar Tipo de Cambio" : "Nuevo Tipo de Cambio"}
            width={500}
            height="auto"
            maxHeight="88vh"
            className="custom-popup"
            deferRendering={false}
            onShown={(e) => {
                e.component.repaint();
            }}
        >
            <Position at="center" my="center" />
            <div className="p-4">
                {formContent}
            </div>

            <ToolbarItem toolbar="bottom" location="after">
                <Button
                    text="Cancelar"
                    onClick={onClose}
                    disabled={loading}
                    stylingMode="text"
                    className="!rounded-dx !bg-main/10"
                />
            </ToolbarItem>
            <ToolbarItem toolbar="bottom" location="after">
                <Button
                    text="Guardar"
                    type="default"
                    stylingMode="contained"
                    onClick={handleSubmit}
                    disabled={loading}
                    className="!bg-focus-300 !rounded-dx shadow-lg shadow-black/20 !text-variant"
                />
            </ToolbarItem>
        </Popup>
    );
};

export default CurrencyRateCreationModal;
