"use client";

import { GenericDataGrid, IGenericDataGridColumn } from "@repo/devextreme";

interface DocumentRecordGridProps {
    gridId: string;
    rows: Record<string, unknown>[];
    columns: IGenericDataGridColumn[];
    noDataText: string;
    loading?: boolean;
    onRefresh?: () => void;
    refreshDisabled?: boolean;
}

/** Grilla de solo lectura para bloques Record[] del comprobante full/payments. */
export default function DocumentRecordGrid({
    gridId,
    rows,
    columns,
    noDataText,
    loading = false,
    onRefresh,
    refreshDisabled = false,
}: DocumentRecordGridProps) {
    const dataSource = rows.map((row, index) => ({
        __rowKey: String(row.id ?? row.line_number ?? row.sequence ?? index),
        ...row,
    }));

    return (
        <div className="w-full h-full min-h-0 p-2">
            <GenericDataGrid
                gridId={gridId}
                keyExpr="__rowKey"
                dataSource={dataSource}
                remoteOperations={false}
                columns={columns}
                allowColumnReordering={true}
                allowColumnResizing={true}
                showBorders={true}
                rowAlternationEnabled={true}
                hoverStateEnabled={true}
                paging={{ enabled: true, pageSize: 50, pageSizes: [20, 50, 100] }}
                sorting={{ mode: "multiple" }}
                filterRow={true}
                headerFilter={false}
                searchPanel={{
                    visible: true,
                    width: 280,
                    placeholder: "Buscar...",
                    highlightSearchText: true,
                }}
                noDataText={loading ? "Cargando..." : noDataText}
                selection={{ mode: "none" }}
                scrolling={{ mode: "standard" }}
                height="100%"
                onToolbarPreparing={
                    onRefresh
                        ? (e) => {
                              e.toolbarOptions.items.unshift({
                                  location: "after",
                                  widget: "dxButton",
                                  options: {
                                      icon: "refresh",
                                      hint: "Actualizar",
                                      disabled: refreshDisabled || loading,
                                      onClick: onRefresh,
                                  },
                              });
                          }
                        : undefined
                }
            />
        </div>
    );
}
