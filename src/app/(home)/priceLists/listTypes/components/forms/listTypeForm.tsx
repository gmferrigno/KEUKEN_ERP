'use client';

import { useAuth } from '@/contexts/AuthContext';
import {
    LIST_TYPE_OPERATION_OPTIONS,
    ROUNDING_METHOD_OPTIONS,
} from '@/app/lib/constants/priceList.constants';
import { PRICE_LIST_POPULATE_MODES } from '@/app/lib/constants/common.constants';
import type { IFListType, IFListTypeCreate } from '@repo/api-contracts/erp';
import { syncDxFormDataAfterPaint } from '@repo/devextreme';
import {
    CATALOG_DRAWER_DROPDOWN_Z_INDEX,
    CATALOG_DRAWER_HOST_CLASS,
} from '@repo/domain-ui/products/components/drawers/constants';
import { listTypesService } from '@repo/erp-services/priceLists/listTypes.service';
import Form, { GroupItem, SimpleItem } from 'devextreme-react/form';
import notify from 'devextreme/ui/notify';
import {
    forwardRef,
    useCallback,
    useEffect,
    useImperativeHandle,
    useMemo,
    useRef,
    useState,
} from 'react';

export interface ListTypeFormHandle {
    submit: () => Promise<void>;
}

export interface ListTypeFormProps {
    active: boolean;
    onSuccess: (listType: IFListType) => void;
    onLoadingChange: (loading: boolean) => void;
}

const emptyListTypeData = {
    code: '',
    name: '',
    operation: 'sale' as const,
    roundingMethod: 'HALF_UP',
    roundingPrecision: 0.01,
    roundingSurcharge: 0,
    maxDiscountPctItem: 0,
    maxDiscountPctOrder: 0,
    minMarginOverCostPct: 0,
    defaultMarginOverCostPct: 0,
    autoPopulate: false,
    defaultPopulateMode: 'empty',
    active: true,
};

export const ListTypeForm = forwardRef<ListTypeFormHandle, ListTypeFormProps>(
    function ListTypeForm({ active, onSuccess, onLoadingChange }, ref) {
        const { token, currentCompany } = useAuth();
        const formRef = useRef<any>(null);
        const populateModeRef = useRef<any>(null);
        const [formData, setFormData] = useState({ ...emptyListTypeData });

        useEffect(() => {
            if (!active) return;
            const nextData = { ...emptyListTypeData };
            setFormData(nextData);
            syncDxFormDataAfterPaint(formRef, nextData);
            requestAnimationFrame(() => {
                populateModeRef.current?.option('disabled', true);
            });
        }, [active]);

        const handleSubmit = useCallback(async () => {
            const formInstance = formRef.current?.instance();
            if (!formInstance?.validate()?.isValid) return;

            if (!token || !currentCompany) {
                notify('Error de autenticación', 'error', 3000);
                return;
            }

            const current = formInstance.option('formData') || formData;
            const autoPopulate = Boolean(current.autoPopulate);
            const payload: IFListTypeCreate = {
                companyId: currentCompany.id,
                code: String(current.code || '').trim().toUpperCase(),
                name: current.name,
                operation: current.operation,
                roundingMethod: current.roundingMethod || 'HALF_UP',
                roundingPrecision: Number(current.roundingPrecision) || 0.01,
                roundingSurcharge: Number(current.roundingSurcharge) || 0,
                maxDiscountPctItem: Number(current.maxDiscountPctItem) || 0,
                maxDiscountPctOrder: Number(current.maxDiscountPctOrder) || 0,
                minMarginOverCostPct: Number(current.minMarginOverCostPct) || 0,
                defaultMarginOverCostPct:
                    Number(current.defaultMarginOverCostPct) || 0,
                autoPopulate,
                defaultPopulateMode: autoPopulate
                    ? current.defaultPopulateMode || 'empty'
                    : null,
                active: current.active ?? true,
            };

            onLoadingChange(true);
            try {
                const created = await listTypesService.create(payload, token);
                notify('Tipo de lista creado exitosamente', 'success', 3000);
                onSuccess(created);
            } catch (error: any) {
                console.error('Error creating list type:', error);
                const message =
                    error instanceof Error && error.message
                        ? error.message
                        : 'Error al crear el tipo de lista';
                notify(message, 'error', 3000);
            } finally {
                onLoadingChange(false);
            }
        }, [formData, token, currentCompany, onSuccess, onLoadingChange]);

        useImperativeHandle(ref, () => ({ submit: handleSubmit }), [handleSubmit]);

        const drawerDropDownOptions = useMemo(
            () => ({
                wrapperAttr: { class: 'popup-menu-container' },
                hideOnParentScroll: false,
                container: `.${CATALOG_DRAWER_HOST_CLASS}`,
                zIndex: CATALOG_DRAWER_DROPDOWN_Z_INDEX,
            }),
            []
        );

        return (
            <Form ref={formRef} formData={formData} labelLocation="top">
                <GroupItem colCount={2}>
                    <SimpleItem
                        dataField="code"
                        label={{ text: 'Código' }}
                        editorType="dxTextBox"
                        editorOptions={{
                            placeholder: 'Ej: MAYOR',
                            maxLength: 40,
                            valueChangeEvent: 'blur',
                            stylingMode: 'filled',
                        }}
                        validationRules={[
                            { type: 'required', message: 'El código es obligatorio' },
                        ]}
                    />
                    <SimpleItem
                        dataField="name"
                        label={{ text: 'Nombre' }}
                        editorType="dxTextBox"
                        editorOptions={{
                            placeholder: 'Ej: Mayorista',
                            valueChangeEvent: 'blur',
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
                            dropDownOptions: drawerDropDownOptions,
                        }}
                    />
                    <SimpleItem
                        dataField="defaultMarginOverCostPct"
                        label={{ text: 'Margen por defecto s/costo (%)' }}
                        editorType="dxNumberBox"
                        editorOptions={{
                            min: 0,
                            showSpinButtons: true,
                            stylingMode: 'filled',
                        }}
                    />
                    <SimpleItem
                        dataField="roundingMethod"
                        label={{ text: 'Redondeo' }}
                        editorType="dxSelectBox"
                        editorOptions={{
                            items: ROUNDING_METHOD_OPTIONS,
                            valueExpr: 'id',
                            displayExpr: 'name',
                            stylingMode: 'filled',
                            dropDownOptions: drawerDropDownOptions,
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
                        dataField="autoPopulate"
                        label={{ text: 'Auto-poblar' }}
                        editorType="dxCheckBox"
                        editorOptions={{
                            text: 'Habilitar',
                            onValueChanged: (e: any) => {
                                if (!e.event) return;
                                populateModeRef.current?.option('disabled', !e.value);
                            },
                        }}
                    />
                    <SimpleItem
                        dataField="defaultPopulateMode"
                        label={{ text: 'Modo población' }}
                        editorType="dxSelectBox"
                        editorOptions={{
                            onInitialized: (e: any) => {
                                populateModeRef.current = e.component;
                            },
                            items: PRICE_LIST_POPULATE_MODES,
                            valueExpr: 'value',
                            displayExpr: 'label',
                            disabled: !formData.autoPopulate,
                            stylingMode: 'filled',
                            dropDownOptions: drawerDropDownOptions,
                        }}
                    />
                    <SimpleItem
                        dataField="active"
                        colSpan={2}
                        label={{ text: 'Estado' }}
                        editorType="dxCheckBox"
                        editorOptions={{ text: 'Activo', stylingMode: 'filled' }}
                    />
                </GroupItem>
            </Form>
        );
    }
);

export default ListTypeForm;
