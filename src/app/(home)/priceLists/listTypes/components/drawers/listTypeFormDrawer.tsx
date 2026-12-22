'use client';

import type { IFListType } from '@repo/api-contracts/erp';
import { Button } from '@repo/devextreme';
import CatalogDrawerShell from '@repo/domain-ui/products/components/drawers/catalogDrawerShell';
import { CATALOG_DRAWER_HOST_CLASS } from '@repo/domain-ui/products/components/drawers/constants';
import { useCallback, useRef, useState } from 'react';
import { ListTypeForm, type ListTypeFormHandle } from '../forms/listTypeForm';

export interface ListTypeFormDrawerProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onSuccess?: (listType: IFListType) => void;
    panelWidth?: number;
}

export function ListTypeFormDrawer({
    open,
    onOpenChange,
    onSuccess,
    panelWidth = 600,
}: ListTypeFormDrawerProps) {
    const formRef = useRef<ListTypeFormHandle>(null);
    const [loading, setLoading] = useState(false);

    const close = useCallback(() => onOpenChange(false), [onOpenChange]);

    const handleSuccess = useCallback(
        (listType: IFListType) => {
            onSuccess?.(listType);
            close();
        },
        [onSuccess, close]
    );

    return (
        <CatalogDrawerShell
            open={open}
            onClose={close}
            title="Nuevo Tipo de Lista"
            panelWidth={panelWidth}
            hostClassName={CATALOG_DRAWER_HOST_CLASS}
            footer={
                <>
                    <Button text="Cancelar" onClick={close} disabled={loading} stylingMode="text" />
                    <Button
                        text="Guardar"
                        type="default"
                        stylingMode="contained"
                        onClick={() => formRef.current?.submit()}
                        disabled={loading}
                    />
                </>
            }
        >
            <ListTypeForm
                ref={formRef}
                active={open}
                onSuccess={handleSuccess}
                onLoadingChange={setLoading}
            />
        </CatalogDrawerShell>
    );
}

export default ListTypeFormDrawer;
