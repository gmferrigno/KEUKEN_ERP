'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Popup, Position, ToolbarItem } from 'devextreme-react/popup';
import Form, { GroupItem, SimpleItem } from 'devextreme-react/form';
import notify from 'devextreme/ui/notify';
import { Button } from '@repo/devextreme';
import { useAuth } from '@/contexts/AuthContext';
import { priceListsService } from '@repo/erp-services/priceLists/priceLists.service';
import { currenciesService } from '@repo/erp-services/payments_services/currencies.service';
import { listTypesService } from '@repo/erp-services/priceLists/listTypes.service';
import { providerService } from '@repo/erp-services/location_services/provider.service';
import {
    PRICE_LIST_STATES,
    PRICE_LIST_POPULATE_MODES,
    FIELD_LIMITS,
} from '@/app/lib/constants/common.constants';
import { canDo } from '@repo/access';
import { CATALOG_DRAWER_HOST_CLASS } from '@repo/domain-ui/products/components/drawers/constants';
import { IFListType, IFOptionItem, IFPriceListCreate } from '@repo/api-contracts/erp';
import ListTypeField from './listTypeField';

const PRICE_LIST_VALIDATION_GROUP = 'priceListCreationForm';
const INHERIT_TYPE_POPULATE = '__TYPE_DEFAULT__';

const isOutsideCatalogDrawer = (e: any) =>
    !(e?.target as HTMLElement | undefined)?.closest?.(`.${CATALOG_DRAWER_HOST_CLASS}`);

interface AddNewPriceListProps {
    isOpen: boolean;
    onClose: () => void;
    onHidden?: () => void;
    onSuccess: () => void;
}

export default function AddNewPriceList({
    isOpen,
    onClose,
    onHidden,
    onSuccess,
}: AddNewPriceListProps) {
    const { token, currentCompany, permissions, isSuperAdmin } = useAuth();
    const canCreateListType =
        isSuperAdmin ||
        (permissions ? canDo('modify', ['commercialPriceLists'], permissions) : false);
    const formRef = useRef<any>(null);
    const [loading, setLoading] = useState(false);

    const [listTypes, setListTypes] = useState<IFListType[]>([]);
    const [currencies, setCurrencies] = useState<any[]>([]);
    const [suppliers, setSuppliers] = useState<IFOptionItem[]>([]);
    const [sourcePricelists, setSourcePricelists] = useState<IFOptionItem[]>([]);
    const [showSourceSelect, setShowSourceSelect] = useState(false);
    const [selectedOperation, setSelectedOperation] = useState<string>('sale');

    const populateOptions = useMemo(
        () => [
            {
                value: INHERIT_TYPE_POPULATE,
                label: 'Heredar del tipo de lista (por defecto)',
            },
            ...PRICE_LIST_POPULATE_MODES,
        ],
        []
    );

    const [formData, setFormData] = useState<any>({
        companyId: currentCompany?.id || '',
        name: '',
        pricelistTypeId: '',
        currencyId: currentCompany?.currencyId || '',
        state: 'draft',
        defaultMarginOverCostPct: 0,
        populateMode: INHERIT_TYPE_POPULATE,
        sourcePricelistId: '',
        supplierId: null as string | null,
        validFrom: null as Date | null,
        validTo: null as Date | null,
    });

    useEffect(() => {
        if (isOpen) {
            const nextData = {
                companyId: currentCompany?.id || '',
                name: '',
                pricelistTypeId: '',
                currencyId: currentCompany?.currencyId || '',
                state: 'draft',
                defaultMarginOverCostPct: 0,
                populateMode: INHERIT_TYPE_POPULATE,
                sourcePricelistId: '',
                supplierId: null,
                validFrom: null,
                validTo: null,
            };
            setFormData(nextData);
            setShowSourceSelect(false);
            setSelectedOperation('sale');

            requestAnimationFrame(() => {
                const formInstance = formRef.current?.instance();
                if (formInstance) {
                    formInstance.reset({ ...nextData });
                    formInstance.updateDimensions?.();
                }
            });
        }
    }, [isOpen, currentCompany?.id, currentCompany?.currencyId]);

    useEffect(() => {
        const fetchCurrencies = async () => {
            if (!isOpen || !token) return;
            try {
                const res = await currenciesService.getAll(token);
                setCurrencies(res?.items || []);
            } catch (err) {
                console.error('Error loading currencies:', err);
            }
        };
        fetchCurrencies();
    }, [isOpen, token]);

    const fetchAuxOptions = useCallback(
        async (selectedCompanyId: string) => {
            if (!token || !selectedCompanyId) {
                setListTypes([]);
                setSourcePricelists([]);
                setSuppliers([]);
                return;
            }
            try {
                const [typesRes, srcRes, supRes] = await Promise.all([
                    listTypesService.getAll(token, selectedCompanyId),
                    priceListsService.getOptions(
                        { companyId: selectedCompanyId, limit: 100 },
                        token
                    ),
                    providerService
                        .getOptions(
                            { companyId: selectedCompanyId, active: true, limit: 200 },
                            token
                        )
                        .catch(() => ({ items: [] })),
                ]);
                setListTypes(typesRes?.items || []);
                setSourcePricelists(srcRes?.items || []);
                setSuppliers(supRes?.items || []);
            } catch (err) {
                console.error('Error loading auxiliary price list data:', err);
            }
        },
        [token]
    );

    useEffect(() => {
        if (isOpen && formData.companyId) {
            void fetchAuxOptions(formData.companyId);
        }
    }, [isOpen, formData.companyId, fetchAuxOptions]);

    const handleListTypeCreated = useCallback((created: IFListType) => {
        setListTypes((prev) =>
            prev.some((t) => t.id === created.id) ? prev : [...prev, created]
        );
        if (created.operation) {
            setSelectedOperation(created.operation);
        }
    }, []);

    const renderListTypeField = useCallback(
        () => (
            <ListTypeField
                listTypes={listTypes}
                formData={formData}
                formRef={formRef}
                validationGroup={PRICE_LIST_VALIDATION_GROUP}
                canCreate={canCreateListType}
                onCreated={handleListTypeCreated}
            />
        ),
        [listTypes, formData, canCreateListType, handleListTypeCreated]
    );

    const toIsoOrUndefined = (val: Date | string | null | undefined) => {
        if (!val) return undefined;
        const d = new Date(val);
        return isNaN(d.getTime()) ? undefined : d.toISOString();
    };

    const handleSubmit = useCallback(async () => {
        const formInstance = formRef.current?.instance();
        const result = formInstance?.validate();
        if (!result?.isValid) return;

        if (!token) {
            notify('Error de autenticación', 'error', 3000);
            return;
        }

        const currentFormData = formInstance?.option('formData') || formData;
        const chosenType = listTypes.find(
            (t) => t.id === currentFormData.pricelistTypeId
        );
        const op = (chosenType?.operation || selectedOperation || 'sale').toLowerCase();

        const effectivePopulate =
            currentFormData.populateMode === INHERIT_TYPE_POPULATE
                ? null
                : currentFormData.populateMode;
        const resolvedModeForCopy =
            effectivePopulate ?? chosenType?.defaultPopulateMode ?? 'empty';
        const isCopyMode =
            resolvedModeForCopy === 'copy_rules' ||
            resolvedModeForCopy === 'copy_rules_remargin';

        if (isCopyMode && !currentFormData.sourcePricelistId) {
            notify(
                'Seleccione la lista de precios origen para copiar reglas',
                'warning',
                3500
            );
            return;
        }

        const validFromIso = toIsoOrUndefined(currentFormData.validFrom);
        const validToIso = toIsoOrUndefined(currentFormData.validTo);
        if (op === 'offer' && !validToIso) {
            notify(
                'Las listas de tipo Oferta requieren fecha Válido Hasta',
                'warning',
                3500
            );
            return;
        }

        setLoading(true);
        try {
            const payload: IFPriceListCreate = {
                companyId: currentFormData.companyId,
                name: currentFormData.name,
                pricelistTypeId: currentFormData.pricelistTypeId,
                currencyId: currentFormData.currencyId,
                state: currentFormData.state || 'draft',
                defaultMarginOverCostPct:
                    Number(currentFormData.defaultMarginOverCostPct) || 0,
                populateMode: effectivePopulate,
                ...(isCopyMode && currentFormData.sourcePricelistId
                    ? { sourcePricelistId: currentFormData.sourcePricelistId }
                    : {}),
                ...(op === 'cost' && currentFormData.supplierId
                    ? { supplierId: currentFormData.supplierId }
                    : {}),
                ...(validFromIso ? { validFrom: validFromIso } : {}),
                ...(op === 'offer' && validToIso ? { validTo: validToIso } : {}),
            };

            await priceListsService.create(payload, token);
            notify('Lista de precios creada exitosamente', 'success', 3000);
            onSuccess();
            onClose();
        } catch (error: any) {
            console.error(error);
            const errorMessage =
                error instanceof Error && error.message
                    ? error.message
                    : 'Error al crear la lista de precios';
            notify(errorMessage, 'error', 3000);
        } finally {
            setLoading(false);
        }
    }, [formData, listTypes, selectedOperation, token, onSuccess, onClose]);

    const isCostType = selectedOperation === 'cost';
    const isOfferType = selectedOperation === 'offer';

    return (
        <Popup
            visible={isOpen}
            onHiding={onClose}
            onHidden={onHidden}
            onShown={(e) => {
                e.component.repaint();
            }}
            dragEnabled={false}
            hideOnOutsideClick={isOutsideCatalogDrawer}
            showCloseButton={true}
            showTitle={true}
            title="Crear Nueva Lista de Precios"
            width={620}
            height="auto"
        >
            <Position at="center" my="center" />
            <div className="p-4 max-h-[78vh] overflow-y-auto custom-scrollbar">
                <Form
                    ref={formRef}
                    formData={formData}
                    labelLocation="top"
                    validationGroup={PRICE_LIST_VALIDATION_GROUP}
                    onFieldDataChanged={(e) => {
                        if (e.dataField === 'pricelistTypeId') {
                            const found = listTypes.find((t) => t.id === e.value);
                            const op = (found?.operation || 'sale').toLowerCase();
                            setSelectedOperation(op);
                            if (found) {
                                formRef.current
                                    ?.instance()
                                    ?.updateData(
                                        'defaultMarginOverCostPct',
                                        found.defaultMarginOverCostPct ?? 0
                                    );
                            }
                            const currentPop =
                                formRef.current?.instance()?.option('formData')
                                    ?.populateMode ?? INHERIT_TYPE_POPULATE;
                            const resolved =
                                currentPop === INHERIT_TYPE_POPULATE
                                    ? found?.autoPopulate
                                        ? found.defaultPopulateMode
                                        : 'empty'
                                    : currentPop;
                            setShowSourceSelect(
                                resolved === 'copy_rules' ||
                                    resolved === 'copy_rules_remargin'
                            );
                        }
                        if (e.dataField === 'populateMode') {
                            const currentTypeId =
                                formRef.current?.instance()?.option('formData')
                                    ?.pricelistTypeId;
                            const found = listTypes.find(
                                (t) => t.id === currentTypeId
                            );
                            const resolved =
                                e.value === INHERIT_TYPE_POPULATE
                                    ? found?.autoPopulate
                                        ? found.defaultPopulateMode
                                        : 'empty'
                                    : e.value;
                            const isCopy =
                                resolved === 'copy_rules' ||
                                resolved === 'copy_rules_remargin';
                            setShowSourceSelect(Boolean(isCopy));
                            if (!isCopy) {
                                formRef.current
                                    ?.instance()
                                    ?.updateData('sourcePricelistId', undefined);
                            }
                        }
                    }}
                >
                    <GroupItem colCount={2}>
                        <SimpleItem
                            dataField="companyId"
                            label={{ text: 'Compañía' }}
                            editorType="dxSelectBox"
                            editorOptions={{
                                items: currentCompany ? [currentCompany] : [],
                                valueExpr: 'id',
                                displayExpr: 'name',
                                readOnly: true,
                                stylingMode: 'filled',
                            }}
                            validationRules={[
                                {
                                    type: 'required',
                                    message: 'La compañía es obligatoria',
                                },
                            ]}
                        />
                        <SimpleItem
                            dataField="name"
                            label={{ text: 'Nombre' }}
                            editorType="dxTextBox"
                            editorOptions={{
                                placeholder: 'Ej: Lista Mayorista 2026',
                                valueChangeEvent: 'blur',
                                stylingMode: 'filled',
                                maxLength: FIELD_LIMITS.stringLong,
                            }}
                            validationRules={[
                                { type: 'required', message: 'El nombre es obligatorio' },
                                {
                                    type: 'stringLength',
                                    max: FIELD_LIMITS.stringLong,
                                    message: `El nombre no puede superar los ${FIELD_LIMITS.stringLong} caracteres`,
                                },
                            ]}
                        />
                        <SimpleItem
                            dataField="pricelistTypeId"
                            label={{ text: 'Tipo de Lista' }}
                            isRequired
                            cssClass="[&_.dx-field-item-content]:!overflow-visible"
                            render={renderListTypeField}
                        />
                        <SimpleItem
                            dataField="currencyId"
                            label={{ text: 'Moneda' }}
                            editorType="dxSelectBox"
                            editorOptions={{
                                items: currencies,
                                valueExpr: 'id',
                                displayExpr: 'name',
                                placeholder: 'Seleccione...',
                                searchEnabled: true,
                                stylingMode: 'filled',
                            }}
                            validationRules={[
                                { type: 'required', message: 'La moneda es obligatoria' },
                            ]}
                        />
                        <SimpleItem
                            dataField="state"
                            label={{ text: 'Estado' }}
                            editorType="dxSelectBox"
                            editorOptions={{
                                items: PRICE_LIST_STATES,
                                valueExpr: 'value',
                                displayExpr: 'label',
                                stylingMode: 'filled',
                            }}
                        />
                        <SimpleItem
                            dataField="defaultMarginOverCostPct"
                            label={{ text: 'Margen por Defecto (%)' }}
                            editorType="dxNumberBox"
                            editorOptions={{
                                showSpinButtons: true,
                                stylingMode: 'filled',
                                min: 0,
                            }}
                        />

                        {isCostType && (
                            <SimpleItem
                                dataField="supplierId"
                                label={{ text: 'Proveedor (Opcional - Lista Costo)' }}
                                editorType="dxSelectBox"
                                colSpan={2}
                                editorOptions={{
                                    items: suppliers,
                                    valueExpr: 'id',
                                    displayExpr: 'label',
                                    placeholder: 'Sin proveedor específico',
                                    searchEnabled: true,
                                    showClearButton: true,
                                    stylingMode: 'filled',
                                    dropDownOptions: {
                                        wrapperAttr: { class: 'popup-menu-container' },
                                    },
                                }}
                            />
                        )}

                        <SimpleItem
                            dataField="validFrom"
                            colSpan={isOfferType ? 1 : 2}
                            label={{ text: 'Válido Desde (Opcional)' }}
                            editorType="dxDateBox"
                            editorOptions={{
                                type: 'datetime',
                                displayFormat: 'dd/MM/yyyy HH:mm',
                                stylingMode: 'filled',
                                showClearButton: true,
                            }}
                        />
                        {isOfferType && (
                            <SimpleItem
                                dataField="validTo"
                                label={{ text: 'Válido Hasta *' }}
                                editorType="dxDateBox"
                                editorOptions={{
                                    type: 'datetime',
                                    displayFormat: 'dd/MM/yyyy HH:mm',
                                    stylingMode: 'filled',
                                }}
                                validationRules={[
                                    {
                                        type: 'required',
                                        message: 'Obligatorio para listas de oferta',
                                    },
                                ]}
                            />
                        )}

                        <SimpleItem
                            dataField="populateMode"
                            label={{ text: 'Modo de Población' }}
                            editorType="dxSelectBox"
                            colSpan={2}
                            editorOptions={{
                                items: populateOptions,
                                valueExpr: 'value',
                                displayExpr: 'label',
                                stylingMode: 'filled',
                            }}
                        />
                        {showSourceSelect && (
                            <SimpleItem
                                dataField="sourcePricelistId"
                                label={{ text: 'Lista de Precios Origen' }}
                                editorType="dxSelectBox"
                                colSpan={2}
                                editorOptions={{
                                    items: sourcePricelists,
                                    valueExpr: 'id',
                                    displayExpr: 'label',
                                    placeholder:
                                        'Seleccione la lista de precios origen...',
                                    searchEnabled: true,
                                    stylingMode: 'filled',
                                }}
                                validationRules={[
                                    {
                                        type: 'required',
                                        message:
                                            'La lista de precios origen es obligatoria',
                                    },
                                ]}
                            />
                        )}
                    </GroupItem>
                </Form>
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
                    text={loading ? 'Creando...' : 'Crear Lista de Precios'}
                    type="default"
                    stylingMode="contained"
                    onClick={handleSubmit}
                    disabled={loading}
                    className="!bg-focus-300 !text-variant"
                />
            </ToolbarItem>
        </Popup>
    );
}
