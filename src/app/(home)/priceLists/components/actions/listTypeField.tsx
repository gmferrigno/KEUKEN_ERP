'use client';

import type { IFListType } from '@repo/api-contracts/erp';
import { GenericSelectBox } from '@repo/devextreme';
import { CatalogCreateShell } from '@repo/domain-ui/products/components/fields/catalogCreateShell';
import { useFormBoundValue } from '@repo/domain-ui/products/components/fields/useFormBoundValue';
import Validator, { RequiredRule } from 'devextreme-react/validator';
import { useCallback, type RefObject } from 'react';
import ListTypeFormDrawer from '../../listTypes/components/drawers/listTypeFormDrawer';

interface ListTypeFieldProps {
    listTypes: IFListType[];
    formData: Record<string, any>;
    formRef: RefObject<any>;
    validationGroup: string;
    canCreate: boolean;
    onCreated: (listType: IFListType) => void;
}

export default function ListTypeField({
    listTypes,
    formData,
    formRef,
    validationGroup,
    canCreate,
    onCreated,
}: ListTypeFieldProps) {
    const { value, onValueChanged, setBoundValue } = useFormBoundValue(
        formData,
        formRef,
        'pricelistTypeId'
    );

    const handleCreated = useCallback(
        (created: IFListType) => {
            onCreated(created);
            setBoundValue(created.id);
        },
        [onCreated, setBoundValue]
    );

    return (
        <CatalogCreateShell
            disabled={!canCreate}
            createTooltip="Mantener para crear tipo de lista"
            drawer={({ open, onOpenChange }) => (
                <ListTypeFormDrawer
                    open={open}
                    onOpenChange={onOpenChange}
                    onSuccess={handleCreated}
                />
            )}
        >
            <GenericSelectBox
                dataSource={listTypes}
                value={value}
                valueExpr="id"
                displayExpr="name"
                searchEnabled
                showClearButton={false}
                stylingMode="filled"
                placeholder="Seleccione..."
                dropDownClassName="popup-menu-container"
                onValueChanged={onValueChanged}
            >
                <Validator validationGroup={validationGroup}>
                    <RequiredRule message="El tipo de lista es obligatorio" />
                </Validator>
            </GenericSelectBox>
        </CatalogCreateShell>
    );
}
