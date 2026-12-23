'use client';

import { listTypesService } from '@repo/erp-services/priceLists/listTypes.service';
import { IFListTypeCreate } from "@repo/api-contracts/erp";
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@repo/devextreme';
import Form, { GroupItem, SimpleItem } from 'devextreme-react/form';
import { Popup, Position, ToolbarItem } from 'devextreme-react/popup';
import notify from 'devextreme/ui/notify';
import { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import {
    LIST_TYPE_OPERATION_OPTIONS,
    ROUNDING_METHOD_OPTIONS,
} from '@/app/lib/constants/priceList.constants';
import { PRICE_LIST_POPULATE_MODES } from '@/app/lib/constants/common.constants';

interface AddNewListTypeProps {
    isOpen: boolean;
    onClose: () => void;
    onHidden?: () => void;
    onSuccess: () => void;
    initialData?: any;
}

const emptyListTypeData = {
    code: '',
    name: '',
    operation: 'sale',
    roundingMethod: 'HALF_UP',
    roundingPrecision: 0.01,
    roundingSurcharge: 0,
    maxDiscountPctItem: 0,
    maxDiscountPctOrder: 0,
    minMarginOverCostPct: 0,
    defaultMarginOverCostPct: 0,
    autoPopulate: false,
    defaultPopulateMode: 'empty' as string | null,
    active: true,
};

export default function AddNewListType({
    isOpen,
    onClose,
    onHidden,
    onSuccess,
    initialData,
}: AddNewListTypeProps) {
    const { token, currentCompany } = useAuth();
    const formRef = useRef<any>(null);
    const populateModeEditorRef = useRef<any>(null);
    const [loading, setLoading] = useState(false);

    const [formData, setFormData] = useState({ ...emptyListTypeData });

    useEffect(() => {
        if (!isOpen) return;

        const nextData = initialData
            ? {
                  code: initialData.code || '',
                  name: initialData.name || '',
                  operation: initialData.operation || 'sale',
                  roundingMethod: initialData.roundingMethod || 'HALF_UP',
                  roundingPrecision: initialData.roundingPrecision ?? 0.01,
                  roundingSurcharge: initialData.roundingSurcharge ?? 0,
                  maxDiscountPctItem:
                      initialData.discountPolicy?.maxDiscountPctItem ??
                      initialData.maxDiscountPctItem ??
                      0,
                  maxDiscountPctOrder:
                      initialData.discountPolicy?.maxDiscountPctOrder ??
                      initialData.maxDiscountPctOrder ??
                      0,
                  minMarginOverCostPct:
                      initialData.discountPolicy?.minMarginOverCostPct ?? 0,
                  defaultMarginOverCostPct:
                      initialData.defaultMarginOverCostPct ?? 0,
                  autoPopulate: Boolean(initialData.autoPopulate),
                  defaultPopulateMode:
                      initialData.defaultPopulateMode || 'empty',
                  active: initialData.active ?? true,
              }
            : { ...emptyListTypeData };

        setFormData(nextData);
        requestAnimationFrame(() => {
            const formInstance = formRef.current?.instance();
            if (formInstance) {
                formInstance.reset({ ...nextData });
                populateModeEditorRef.current?.option(
                    'disabled',
                    !nextData.autoPopulate
                );
                formInstance.updateDimensions?.();
            }
        });
    }, [isOpen, initialData]);

    const handleHidden = useCallback(() => {
        setFormData({ ...emptyListTypeData });
        setLoading(false);
        onHidden?.();
    }, [onHidden]);

    const handleCreate = useCallback(async () => {
        const formInstance = formRef.current?.instance();
        const result = formInstance?.validate();
        if (!result?.isValid) return;

        if (!token || !currentCompany) {
            notify('Error de autenticación', 'error', 3000);
            return;
        }

        const currentFormData = formInstance?.option('formData') || formData;
        const autoPopulate = Boolean(currentFormData.autoPopulate);
        if (autoPopulate && !currentFormData.defaultPopulateMode) {
            notify(
                'Seleccione el modo de población por defecto cuando Auto-poblar está activo',
                'warning',
                3500
            );
            return;
        }

        setLoading(true);
        try {
            if (initialData?.id) {
                await listTypesService.update(
                    initialData.id,
                    {
                        name: currentFormData.name,
                        roundingMethod: currentFormData.roundingMethod || 'HALF_UP',
                        roundingPrecision:
                            Number(currentFormData.roundingPrecision) || 0.01,
                        roundingSurcharge:
                            Number(currentFormData.roundingSurcharge) || 0,
                        maxDiscountPctItem:
                            Number(currentFormData.maxDiscountPctItem) || 0,
                        maxDiscountPctOrder:
                            Number(currentFormData.maxDiscountPctOrder) || 0,
                        minMarginOverCostPct:
                            Number(currentFormData.minMarginOverCostPct) || 0,
                        defaultMarginOverCostPct:
                            Number(currentFormData.defaultMarginOverCostPct) || 0,
                        autoPopulate,
                        defaultPopulateMode: autoPopulate
                            ? currentFormData.defaultPopulateMode || 'empty'
                            : null,
                        active: currentFormData.active ?? true,
                    },
                    token
                );
                notify('Tipo de lista actualizado exitosamente', 'success', 3000);
            } else {
                const data: IFListTypeCreate = {
                    companyId: currentCompany.id,
                    code: String(currentFormData.code || '').trim().toUpperCase(),
                    name: currentFormData.name,
                    operation: currentFormData.operation,
                    roundingMethod: currentFormData.roundingMethod || 'HALF_UP',
                    roundingPrecision:
                        Number(currentFormData.roundingPrecision) || 0.01,
                    roundingSurcharge:
                        Number(currentFormData.roundingSurcharge) || 0,
                    maxDiscountPctItem:
                        Number(currentFormData.maxDiscountPctItem) || 0,
                    maxDiscountPctOrder:
                        Number(currentFormData.maxDiscountPctOrder) || 0,
                    minMarginOverCostPct:
                        Number(currentFormData.minMarginOverCostPct) || 0,
                    defaultMarginOverCostPct:
                        Number(currentFormData.defaultMarginOverCostPct) || 0,
                    autoPopulate,
                    defaultPopulateMode: autoPopulate
                        ? currentFormData.defaultPopulateMode || 'empty'
                        : null,
                    active: currentFormData.active ?? true,
                };
                await listTypesService.create(data, token);
                notify('Tipo de lista creado exitosamente', 'success', 3000);
            }
            onSuccess();
            onClose();
        } catch (error: any) {
            console.error(error);
            const errorMessage =
                error instanceof Error && error.message
                    ? error.message
                    : 'Error al guardar el tipo de lista';
            notify(errorMessage, 'error', 3000);
        } finally {
            setLoading(false);
        }
    }, [formData, token, currentCompany, initialData?.id, onSuccess, onClose]);

    const formContent = useMemo(
        () => (
            <Form
                ref={formRef}
                formData={formData}
                labelLocation="top"
                colCount={2}
            >
                <GroupItem colSpan={2} colCount={2} caption="Identidad y Operación">
                    <SimpleItem
                        dataField="code"
                        label={{ text: 'Código *' }}
                        editorType="dxTextBox"
                        editorOptions={{
                            placeholder: 'Ej: MAYOR',
                            maxLength: 40,
                            stylingMode: 'filled',
                            disabled: !!initialData?.id,
                        }}
                        validationRules={[
                            { type: 'required', message: 'El código es obligatorio' },
                        ]}
                    />

                    <SimpleItem
                        dataField="name"
                        label={{ text: 'Nombre *' }}
                        editorType="dxTextBox"
                        editorOptions={{
                            placeholder: 'Ej: Mayorista',
                            stylingMode: 'filled',
                        }}
                        validationRules={[
                            { type: 'required', message: 'El nombre es obligatorio' },
                        ]}
                    />

                    <SimpleItem
                        dataField="operation"
                        label={{ text: 'Operación' }}
                        editorType="dxSelectBox"
                        editorOptions={{
                            dataSource: LIST_TYPE_OPERATION_OPTIONS,
                            valueExpr: 'id',
                            displayExpr: 'name',
                            stylingMode: 'filled',
                            disabled: !!initialData?.id,
                            dropDownOptions: {
                                wrapperAttr: { class: 'popup-menu-container' },
                            },
                        }}
                    />

                    <SimpleItem
                        dataField="defaultMarginOverCostPct"
                        label={{ text: 'Margen s/Costo por defecto (%)' }}
                        editorType="dxNumberBox"
                        editorOptions={{
                            min: 0,
                            showSpinButtons: true,
                            stylingMode: 'filled',
                        }}
                    />
                </GroupItem>

                <GroupItem colSpan={2} colCount={3} caption="Redondeo del Tipo">
                    <SimpleItem
                        dataField="roundingMethod"
                        label={{ text: 'Método' }}
                        editorType="dxSelectBox"
                        editorOptions={{
                            items: ROUNDING_METHOD_OPTIONS,
                            valueExpr: 'id',
                            displayExpr: 'name',
                            stylingMode: 'filled',
                            dropDownOptions: {
                                wrapperAttr: { class: 'popup-menu-container' },
                            },
                        }}
                    />
                    <SimpleItem
                        dataField="roundingPrecision"
                        label={{ text: 'Precisión' }}
                        editorType="dxNumberBox"
                        editorOptions={{
                            min: 0.0001,
                            step: 0.01,
                            format: '#,##0.####',
                            stylingMode: 'filled',
                        }}
                    />
                    <SimpleItem
                        dataField="roundingSurcharge"
                        label={{ text: 'Recargo / Ajuste' }}
                        editorType="dxNumberBox"
                        editorOptions={{
                            step: 0.01,
                            format: '#,##0.##',
                            stylingMode: 'filled',
                        }}
                    />
                </GroupItem>

                <GroupItem colSpan={2} colCount={3} caption="Política de Descuento">
                    <SimpleItem
                        dataField="maxDiscountPctItem"
                        label={{ text: 'Desc. Máx Item (%)' }}
                        editorType="dxNumberBox"
                        editorOptions={{
                            min: 0,
                            max: 100,
                            showSpinButtons: true,
                            stylingMode: 'filled',
                        }}
                    />
                    <SimpleItem
                        dataField="maxDiscountPctOrder"
                        label={{ text: 'Desc. Máx Orden (%)' }}
                        editorType="dxNumberBox"
                        editorOptions={{
                            min: 0,
                            max: 100,
                            showSpinButtons: true,
                            stylingMode: 'filled',
                        }}
                    />
                    <SimpleItem
                        dataField="minMarginOverCostPct"
                        label={{ text: 'Margen Mín. s/Costo (%)' }}
                        editorType="dxNumberBox"
                        editorOptions={{
                            showSpinButtons: true,
                            stylingMode: 'filled',
                        }}
                    />
                </GroupItem>

                <GroupItem colSpan={2} colCount={2} caption="Población Inicial y Estado">
                    <SimpleItem
                        dataField="autoPopulate"
                        label={{ text: 'Auto-poblar nuevas listas' }}
                        editorType="dxCheckBox"
                        editorOptions={{
                            text: 'Habilitar población automática',
                            onValueChanged: (e: any) => {
                                if (!e.event) return;
                                populateModeEditorRef.current?.option(
                                    'disabled',
                                    !e.value
                                );
                            },
                        }}
                    />
                    <SimpleItem
                        dataField="defaultPopulateMode"
                        label={{ text: 'Modo por defecto' }}
                        editorType="dxSelectBox"
                        editorOptions={{
                            onInitialized: (e: any) => {
                                populateModeEditorRef.current = e.component;
                            },
                            items: PRICE_LIST_POPULATE_MODES,
                            valueExpr: 'value',
                            displayExpr: 'label',
                            disabled: !formData.autoPopulate,
                            stylingMode: 'filled',
                            dropDownOptions: {
                                wrapperAttr: { class: 'popup-menu-container' },
                            },
                        }}
                    />
                    <SimpleItem
                        dataField="active"
                        colSpan={2}
                        label={{ text: 'Estado' }}
                        editorType="dxCheckBox"
                        editorOptions={{
                            text: 'Activo',
                            stylingMode: 'filled',
                        }}
                    />
                </GroupItem>
            </Form>
        ),
        [formData, initialData?.id]
    );

    return (
        <Popup
            visible={isOpen}
            onHiding={onClose}
            onHidden={handleHidden}
            dragEnabled={false}
            hideOnOutsideClick={true}
            showCloseButton={true}
            showTitle={true}
            title={
                initialData?.id
                    ? 'Editar Tipo de Lista'
                    : 'Crear Nuevo Tipo de Lista'
            }
            width={650}
            height="auto"
            className="custom-popup"
            deferRendering={false}
            onShown={(e) => {
                e.component.repaint();
                populateModeEditorRef.current?.option(
                    'disabled',
                    !formData.autoPopulate
                );
            }}
        >
            <Position at="center" my="center" />
            <div className="p-4 max-h-[75vh] overflow-y-auto custom-scrollbar">
                {formContent}
            </div>

            <ToolbarItem toolbar="bottom" location="after">
                <Button
                    text="Cancelar"
                    onClick={onClose}
                    disabled={loading}
                    stylingMode="text"
                    className="!bg-main/10"
                />
            </ToolbarItem>
            <ToolbarItem toolbar="bottom" location="after">
                <Button
                    text="Guardar"
                    type="default"
                    stylingMode="contained"
                    onClick={handleCreate}
                    disabled={loading}
                    className="!bg-focus-300 !text-variant"
                />
            </ToolbarItem>
        </Popup>
    );
}
