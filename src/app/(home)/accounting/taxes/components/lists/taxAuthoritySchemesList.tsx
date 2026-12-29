'use client';

import { useMemo, useState } from 'react';
import { localizationService } from '@repo/erp-services/localization.service';
import { escapeHtml, escapeHtmlValue, GenericDataGrid, IGenericDataGridColumn, SelectBox  } from '@repo/devextreme';
import { useAuth } from '@/contexts/AuthContext';
import { CheckBox } from 'devextreme-react/check-box';
import CustomStore from 'devextreme/data/custom_store';
import notify from 'devextreme/ui/notify';

export default function TaxAuthoritySchemesList() {
    const { token, includeInactive } = useAuth();
    const [selectedAuthorityId, setSelectedAuthorityId] = useState<string | null>(null);

    const authorities = useMemo(() => [
        { id: 'AFIP', name: 'AFIP' }
    ], []);

    const dataSource = useMemo(() => {
        return new CustomStore({
            key: 'id',
            load: async () => {
                try {
                    const data = await localizationService.getTaxAuthoritySchemes('AR', token, selectedAuthorityId || undefined);
                    return {
                        data,
                        totalCount: data.length
                    };
                } catch (error: any) {
                    console.error('Error loading tax authority schemes:', error);
                    const errorMessage = error instanceof Error && error.message ? error.message : 'Error al cargar esquemas de la autoridad de impuestos';
                    notify(errorMessage, 'error', 3000);
                    return { data: [], totalCount: 0 };
                }
            },
        });
    }, [token, selectedAuthorityId]);

    const columns: IGenericDataGridColumn[] = useMemo(() => [
        {
            dataField: 'id',
            caption: 'ID',
            visible: false,
        },
        {
            dataField: 'countryCode',
            caption: 'País',
            width: 80,
            alignment: 'center',
        },
        {
            dataField: 'authorityCode',
            caption: 'Autoridad',
            width: 120,
            alignment: 'center',
        },
        {
            dataField: 'schemeCode',
            caption: 'Cód. Esquema',
            width: 120,
            alignment: 'center',
        },
        {
            dataField: 'schemeGroup',
            caption: 'Grupo',
            width: 120,
            alignment: 'center',
            cellTemplate: (container: HTMLElement, options: any) => {
                const val = options.value || '-';
                container.innerHTML = `<span class="capitalize">${escapeHtmlValue(val)}</span>`;
            }
        },
        {
            dataField: 'wsPayloadPath',
            caption: 'WS Payload Path',
            width: 150,
            visible: false,
        },
        {
            dataField: 'localName',
            caption: 'Nombre Local',
        },
        {
            dataField: 'description',
            caption: 'Descripción',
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
        <div className="flex flex-col w-full min-w-full h-full rounded-dx font-sans overflow-hidden">
            <div className="w-full h-full flex flex-col">
                <div className="mb-1.5 w-full flex flex-col items-end justify-between gap-2">
                    <div className="flex w-full items-center gap-4">
                        <div className="w-full">
                            <SelectBox
                                dataSource={authorities}
                                valueExpr="id"
                                displayExpr="name"
                                value={selectedAuthorityId}
                                onValueChanged={(e) => setSelectedAuthorityId(e.value)}
                                placeholder="Seleccione una autoridad de impuestos..."
                                searchEnabled={true}
                                showClearButton={true}
                                stylingMode="filled"
                                elementAttr={{ class: "rounded-dx" }}
                            />
                        </div>
                    </div>
                </div>

                <div className="w-full flex-1 min-h-0 flex flex-col">
                    <GenericDataGrid
                        gridId="tax-authority-schemes-grid"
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
                            placeholder: 'Buscar esquemas de autoridad...',
                            highlightSearchText: true
                        }}
                        noDataText={selectedAuthorityId ? "No se encontraron esquemas para esta autoridad" : "No se encontraron esquemas de autoridad de impuestos"}
                        selection={{ mode: 'none' }}
                        export={{
                            enabled: true,
                            fileName: 'Esquemas_Autoridad',
                            formats: ['xlsx']
                        }}
                    />
                </div>
            </div>
        </div>
    );
}
