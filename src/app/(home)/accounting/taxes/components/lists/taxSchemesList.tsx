'use client';

import { useMemo } from 'react';
import { localizationService } from '@repo/erp-services/localization.service';
import { escapeHtml, escapeHtmlValue, GenericDataGrid, IGenericDataGridColumn  } from '@repo/devextreme';
import { useAuth } from '@/contexts/AuthContext';
import CustomStore from 'devextreme/data/custom_store';
import { CheckBox } from 'devextreme-react/check-box';
import notify from 'devextreme/ui/notify';

export default function TaxSchemesList() {
    const { token, includeInactive } = useAuth();

    const dataSource = useMemo(() => {
        return new CustomStore({
            key: 'id',
            load: async () => {
                try {
                    const data = await localizationService.getTaxSchemes('AR', token);
                    return {
                        data,
                        totalCount: data.length
                    };
                } catch (error: any) {
                    console.error('Error loading tax schemes:', error);
                    const errorMessage = error instanceof Error && error.message ? error.message : 'Error al cargar categorías de impuestos';
                    notify(errorMessage, 'error', 3000);
                    return { data: [], totalCount: 0 };
                }
            },
        });
    }, [token]);

    const columns: IGenericDataGridColumn[] = useMemo(() => [
        {
            dataField: 'id',
            caption: 'ID',
            visible: false,
        },
        {
            dataField: 'countryCode',
            caption: 'País',
            width: 100,
            alignment: 'center',
        },
        {
            dataField: 'taxCategoryCode',
            caption: 'Código Categoría',
            width: 150,
            alignment: 'center',
        },
        {
            dataField: 'localName',
            caption: 'Nombre Local',
        },
        {
            dataField: 'localLabel',
            caption: 'Etiqueta Local',
            width: 150,
            alignment: 'center',
        },
        {
            dataField: 'taxRate',
            caption: 'Tasa (%)',
            dataType: 'number',
            width: 120,
            alignment: 'right',
            cellTemplate: (container: HTMLElement, options: any) => {
                container.innerHTML = `<span>${escapeHtmlValue(options.value ?? 0)}%</span>`;
            }
        },
        {
            dataField: 'active',
            caption: 'Activo',
            width: 100,
            alignment: 'center',
            visible: includeInactive,
            cellRender: (cellData: any) => (
                <div className="flex justify-center items-center h-full">
                    <CheckBox value={cellData.value} readOnly />
                </div>
            )
        }
    ], [includeInactive]);

    return (
        <div className="w-full h-full flex flex-col">
            <div className="w-full flex-1 min-h-0">
                <GenericDataGrid
                    gridId="tax-schemes-grid"
                    keyExpr="id"
                    dataSource={dataSource}
                    remoteOperations={false}
                    columns={columns}
                    columnDefaults={{ allowFiltering: true, allowHeaderFiltering: true }}
                    allowColumnReordering={true}
                    allowColumnResizing={true}
                    showBorders={true}
                    rowAlternationEnabled={true}
                    hoverStateEnabled={true}
                    paging={{ enabled: true, pageSize: 20 }}
                    sorting={{ mode: 'multiple' }}
                    filterRow={true}
                    headerFilter={true}
                    searchPanel={{
                        visible: true,
                        width: 350,
                        placeholder: 'Buscar categorías...',
                        highlightSearchText: true
                    }}
                    noDataText="No se encontraron categorías de impuestos"
                    selection={{ mode: 'none' }}
                    export={{
                        enabled: true,
                        fileName: 'Categorias_de_Impuestos',
                        formats: ['xlsx']
                    }}
                />
            </div>
        </div>
    );
}
