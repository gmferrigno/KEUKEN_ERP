'use client';

import { stockService } from "@repo/erp-services/stock.service";
import { GenericSectionCard } from "@repo/custom-components";
import { Button, escapeHtmlValue, GenericDataGrid, IGenericDataGridColumn } from '@repo/devextreme';
import { useAuth } from "@/contexts/AuthContext";
import { createGridStateStorage } from "@/lib/storage/gridStateStorage";
import { TextBox } from "devextreme-react/text-box";
import CustomStore from "devextreme/data/custom_store";
import { useCallback, useMemo, useRef, useState } from "react";

const SKU_CHIP =
    'px-1.5 py-0 bg-primary-950/40 text-[11px] text-main rounded font-mono uppercase';

const StockByLocationList = () => {
    const gridRef = useRef<any>(null);
    const [locationQuery, setLocationQuery] = useState("");
    const locationQueryRef = useRef("");
    const [refreshVersion, setRefreshVersion] = useState(0);

    const { token, currentCompany } = useAuth();

    const { customLoad, customSave } = createGridStateStorage({ gridId: 'stock-by-location' });

    const handleConsult = useCallback(() => {
        locationQueryRef.current = locationQuery.trim();
        setRefreshVersion((v) => v + 1);
        gridRef.current?.instance?.()?.refresh?.() ?? gridRef.current?.refresh?.();
    }, [locationQuery]);

    const dataSource = useMemo(() => {
        return new CustomStore({
            key: 'virtualId',
            load: async (loadOptions: any) => {
                const locationToSearch =
                    locationQueryRef.current ||
                    String(loadOptions.searchValue ?? "").trim();

                if (!locationToSearch) {
                    return { data: [], totalCount: 0 };
                }

                try {
                    const response = await stockService.getStockByLocation(
                        locationToSearch,
                        token,
                        currentCompany?.id
                    );
                    const itemsWithId = response.lines.map((item: any) => ({
                        ...item,
                        locationPath: response.locationPath,
                        locationName: response.locationName,
                        virtualId: item.id
                    }));

                    return {
                        data: itemsWithId,
                        totalCount: itemsWithId.length
                    };
                } catch (error) {
                    console.error("Error loading stock by location:", error);
                    return { data: [], totalCount: 0 };
                }
            }
        });
    }, [token, currentCompany?.id, refreshVersion]);

    const columns: IGenericDataGridColumn[] = useMemo(() => [
        {
            dataField: "itemSku",
            caption: "SKU",
            defaultWidth: 150,
            minWidth: 50,
            alignment: "left",
            allowSorting: false,
            cellTemplate: (container: HTMLElement, options: any) => {
                const value = options.value || 'N/A';
                container.innerHTML = `<span class="${SKU_CHIP}">${escapeHtmlValue(value)}</span>`;
            }
        },
        {
            dataField: "itemName",
            caption: "Producto",
            allowSorting: false,
            minWidth: 250,
            cellTemplate: (container: HTMLElement, options: any) => {
                const value = options.value || 'N/A';
                const productName = options.data.productName || '';
                container.innerHTML = `
                    <div class="flex flex-col gap-0">
                        <span class="font-semibold text-[11px] leading-tight">${escapeHtmlValue(value)}</span>
                        <span class="text-[9px] leading-tight opacity-40 uppercase tracking-tight">${escapeHtmlValue(productName)}</span>
                    </div>
                `;
            }
        },
        {
            dataField: "itemId",
            caption: "ID",
            defaultWidth: 220,
            minWidth: 50,
            allowSorting: false,
            cellTemplate: (container: HTMLElement, options: any) => {
                const path = options.value || 'N/A';
                container.innerHTML = `
                    <div class="flex items-center gap-1.5 text-[11px] leading-tight">
                        <i class="dx-icon-folder text-[12px] text-focus-400/60"></i>
                        <span class="font-medium">${escapeHtmlValue(path)}</span>
                    </div>
                `;
            }
        },
        {
            dataField: "locationPath",
            caption: "Ubicación",
            defaultWidth: 220,
            minWidth: 50,
            allowSorting: false,
            cellTemplate: (container: HTMLElement, options: any) => {
                const path = options.value || 'N/A';
                container.innerHTML = `
                    <div class="flex items-center gap-1.5 text-[11px] leading-tight">
                        <i class="dx-icon-folder text-[12px] text-focus-400/60"></i>
                        <span class="font-medium">${escapeHtmlValue(path)}</span>
                    </div>
                `;
            }
        },
        {
            dataField: "batchName",
            caption: "Lote",
            defaultWidth: 140,
            minWidth: 50,
            alignment: "center",
            allowSorting: false,
            cellTemplate: (container: HTMLElement, options: any) => {
                const batch = options.value || 'Sin asignar';
                const opacity = options.value ? 'opacity-100' : 'opacity-30 italic';
                container.innerHTML = `
                    <span class="inline-flex items-center justify-center px-1.5 py-[1px] bg-main/5 rounded border border-main/10 text-[11px] leading-none ${opacity}">
                        ${escapeHtmlValue(batch)}
                    </span>
                `;
            }
        },
        {
            dataField: "quantity",
            caption: "Stock Físico",
            alignment: "left",
            defaultWidth: 140,
            minWidth: 50,
            allowSorting: false,
            cellTemplate: (container: HTMLElement, options: any) => {
                container.innerHTML = `
                    <span class="text-[12px] font-medium">${escapeHtmlValue(options.value ?? 0)} <span class="text-[10px] opacity-40 font-normal ml-0.5">${escapeHtmlValue(options.data.uomName || '')}</span></span>
                `;
            }
        },
        {
            dataField: "available",
            caption: "Disponible",
            defaultWidth: 140,
            minWidth: 50,
            alignment: "left",
            allowSorting: false,
            cellTemplate: (container: HTMLElement, options: any) => {
                container.innerHTML = `
                    <span class="text-[12px] font-medium">${escapeHtmlValue(options.value ?? 0)} <span class="text-[10px] opacity-40 font-normal ml-0.5">${escapeHtmlValue(options.data.uomName || '')}</span></span>
                `;
            }
        },
    ], []);

    return (
        <div className="flex flex-col w-full h-full min-h-0 gap-2">
            <GenericSectionCard
                className="shrink-0 !border-variant/20 !p-1 !gap-1.5"
                bodyClassName="!p-2 !border-variant/20"
            >
                <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-x-2 gap-y-1.5">
                    <div className="flex flex-col gap-0.5 col-span-2 md:col-span-3 xl:col-span-4">
                        <label className="text-[11px] text-main/60 leading-tight">
                            Ubicación
                        </label>
                        <TextBox
                            value={locationQuery}
                            stylingMode="filled"
                            placeholder="ID, ruta o patrón"
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setLocationQuery(String(e.value ?? ""));
                            }}
                            onEnterKey={handleConsult}
                            width="100%"
                        />
                    </div>
                    <div className="flex items-end justify-end gap-1.5 col-span-2 md:col-span-1 md:col-start-4 xl:col-start-8">
                        <Button
                            text="Consultar"
                            type="default"
                            stylingMode="contained"
                            disabled={!locationQuery.trim()}
                            onClick={handleConsult}
                            className="!bg-focus-300 !text-variant"
                        />
                    </div>
                </div>
            </GenericSectionCard>

            <div className="flex-1 min-h-0">
                <GenericDataGrid
                    ref={gridRef}
                    dataSource={dataSource}
                    columns={columns}
                    gridId="stock-by-location"
                    remoteOperations={{
                        filtering: true,
                        paging: false,
                        sorting: false
                    }}
                    className="custom-grid-styles"
                    keyExpr="virtualId"
                    allowColumnResizing={true}
                    columnResizingMode="nextColumn"
                    width="100%"
                    columnAutoWidth={false}
                    showBorders={true}
                    stateStoring={{
                        enabled: true,
                        customLoad: customLoad,
                        customSave: customSave,
                    }}
                    searchPanel={{
                        visible: false,
                        width: 280,
                        placeholder: "Buscar ubicación o patrón...",
                        highlightSearchText: false
                    }}
                    filterRow={false}
                    headerFilter={false}
                    columnChooser={true}
                    noDataText={
                        locationQueryRef.current
                            ? "Sin stock en esa ubicación"
                            : "Consultá una ubicación"
                    }
                    paging={{
                        enabled: true,
                        pageSize: 20,
                        pageSizes: [10, 20, 50, 100]
                    }}
                    showDefaultToolbarItems={true}
                    toolbarItems={[
                        { name: 'exportButton', location: 'after' },
                        { name: 'columnChooserButton', location: 'after' },
                    ]}
                />
            </div>
        </div>
    );
};

export default StockByLocationList;
