"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Popup, Position, ToolbarItem } from "devextreme-react/popup";
import { TextArea } from "devextreme-react/text-area";
import { TextBox } from "devextreme-react/text-box";
import { DateBox } from "devextreme-react/date-box";
import {
    Button,
    SelectBox,
    GenericDataGrid,
    IGenericDataGridColumn,
} from "@repo/devextreme";
import CustomStore from "devextreme/data/custom_store";
import notify from "devextreme/ui/notify";
import { useAuth } from "@/contexts/AuthContext";
import {
    IFTaxAuthority,
    IFWithholdingRegistry,
    IFWithholdingRegistryImport,
} from "@repo/api-contracts/erp";
import { withholdingsService } from "@repo/erp-services/accountant/withholdings.service";
import { localizationService } from "@repo/erp-services/localization.service";
import {
    REGISTRY_FORMAT_OPTIONS,
    amountTypeLabel,
    mapError,
    toIsoDate,
} from "../lib/withholdingFields";

interface Props {
    canModify: boolean;
}

/** Consulta e importación de padrón de retenciones. */
export default function WithholdingRegistriesPanel({ canModify }: Props) {
    const { token, currentCompany } = useAuth();
    const gridRef = useRef<any>(null);
    const [authorities, setAuthorities] = useState<IFTaxAuthority[]>([]);
    const [authorityId, setAuthorityId] = useState<string | undefined>();
    const [taxIdFilter, setTaxIdFilter] = useState("");
    const [asOf, setAsOf] = useState<Date | null>(null);
    const [importBatchId, setImportBatchId] = useState("");
    const [refreshVersion, setRefreshVersion] = useState(0);

    const [importOpen, setImportOpen] = useState(false);
    const [importing, setImporting] = useState(false);
    const [importAuthorityId, setImportAuthorityId] = useState("");
    const [importFormat, setImportFormat] = useState("generic_json");
    const [payloadText, setPayloadText] = useState("");

    const [detailOpen, setDetailOpen] = useState(false);
    const [detail, setDetail] = useState<IFWithholdingRegistry | null>(null);
    const [detailLoading, setDetailLoading] = useState(false);

    const countryCode =
        (currentCompany as { countryCode?: string; country_code?: string } | null)
            ?.countryCode ||
        (currentCompany as { countryCode?: string; country_code?: string } | null)
            ?.country_code ||
        "AR";

    useEffect(() => {
        if (!token || !currentCompany?.id) return;
        localizationService
            .getTaxAuthorities({ countryCode }, token, currentCompany.id)
            .then(setAuthorities)
            .catch(() => setAuthorities([]));
    }, [token, currentCompany?.id, countryCode]);

    const authorityLabel = (item: IFTaxAuthority) =>
        item ? `${item.code} · ${item.name}` : "";

    const bump = useCallback(() => {
        setRefreshVersion((v) => v + 1);
        gridRef.current?.refresh?.() ?? gridRef.current?.instance?.()?.refresh?.();
    }, []);

    const dataSource = useMemo(
        () =>
            new CustomStore({
                key: "id",
                load: async (loadOptions: any) => {
                    if (!token || !currentCompany?.id) return { data: [], totalCount: 0 };
                    void refreshVersion;
                    try {
                        const res = await withholdingsService.getRegistries(
                            {
                                authorityId,
                                taxId: taxIdFilter.trim() || undefined,
                                asOf: toIsoDate(asOf) || undefined,
                                importBatchId: importBatchId.trim() || undefined,
                                limit: loadOptions.take || 50,
                                offset: loadOptions.skip || 0,
                            },
                            token,
                            currentCompany.id
                        );
                        return {
                            data: res.items || [],
                            totalCount: res.total ?? res.items?.length ?? 0,
                        };
                    } catch (error) {
                        notify(mapError(error, "No se pudo cargar el padrón"), "error", 3500);
                        return { data: [], totalCount: 0 };
                    }
                },
            }),
        [
            token,
            currentCompany?.id,
            authorityId,
            taxIdFilter,
            asOf,
            importBatchId,
            refreshVersion,
        ]
    );

    const openDetail = async (id: string) => {
        if (!token || !currentCompany?.id) return;
        setDetailOpen(true);
        setDetail(null);
        setDetailLoading(true);
        try {
            const row = await withholdingsService.getRegistryById(
                id,
                token,
                currentCompany.id
            );
            setDetail(row);
        } catch (error) {
            notify(mapError(error, "No se pudo cargar el detalle"), "error", 3500);
            setDetailOpen(false);
        } finally {
            setDetailLoading(false);
        }
    };

    const openImport = () => {
        setImportAuthorityId(authorityId || "");
        setImportFormat("generic_json");
        setPayloadText("");
        setImportOpen(true);
    };

    const handleImport = async () => {
        if (!token || !currentCompany?.id || !canModify) return;
        if (!importAuthorityId) {
            notify("Seleccioná la autoridad del padrón", "warning", 2500);
            return;
        }
        if (!payloadText.trim()) {
            notify("Pegá el contenido a importar", "warning", 2500);
            return;
        }

        const payload: IFWithholdingRegistryImport = {
            companyId: currentCompany.id,
            authorityId: importAuthorityId,
            format: importFormat,
        };

        try {
            if (importFormat === "generic_json") {
                const parsed = JSON.parse(payloadText);
                if (Array.isArray(parsed)) {
                    payload.entries = parsed;
                } else if (parsed && typeof parsed === "object" && Array.isArray(parsed.entries)) {
                    payload.entries = parsed.entries;
                } else {
                    notify(
                        'JSON inválido: usá un array de entradas o { "entries": [...] }',
                        "warning",
                        3500
                    );
                    return;
                }
            } else {
                payload.payload = payloadText;
            }
        } catch {
            notify("JSON inválido", "warning", 2500);
            return;
        }

        setImporting(true);
        try {
            const result = await withholdingsService.importRegistry(payload, token);
            notify(
                `Importado: ${result.created} altas, ${result.updated} updates (lote ${result.importBatchId})`,
                "success",
                4500
            );
            setImportOpen(false);
            setImportBatchId(result.importBatchId);
            setAuthorityId(result.authorityId || importAuthorityId);
            bump();
        } catch (error) {
            notify(mapError(error, "No se pudo importar el padrón"), "error", 4000);
        } finally {
            setImporting(false);
        }
    };

    const onFileSelected = async (file: File | null) => {
        if (!file) return;
        const text = await file.text();
        setPayloadText(text);
        const lower = file.name.toLowerCase();
        if (lower.endsWith(".csv") && importFormat === "generic_json") {
            setImportFormat("arba_csv");
        }
    };

    const columns: IGenericDataGridColumn[] = useMemo(
        () => [
            {
                dataField: "authorityCode",
                caption: "Autoridad",
                width: 110,
                calculateCellValue: (row: IFWithholdingRegistry) =>
                    row.authorityCode ||
                    authorities.find((a) => a.id === row.authorityId)?.code ||
                    "—",
            },
            { dataField: "taxId", caption: "CUIT / tax id", width: 130 },
            {
                dataField: "rate",
                caption: "Tasa",
                width: 90,
                dataType: "number",
            },
            {
                dataField: "amountType",
                caption: "Tipo",
                width: 100,
                calculateCellValue: (row: IFWithholdingRegistry) =>
                    amountTypeLabel(row.amountType),
            },
            { dataField: "validFrom", caption: "Desde", width: 110, dataType: "date" },
            { dataField: "validTo", caption: "Hasta", width: 110, dataType: "date" },
            { dataField: "regimeCode", caption: "Régimen", width: 110 },
            { dataField: "sourceFormat", caption: "Formato", width: 120 },
            { dataField: "importBatchId", caption: "Lote", width: 160 },
        ],
        [authorities]
    );

    return (
        <div className="flex flex-col w-full h-full min-h-0 gap-2 p-1">
            <div className="flex flex-wrap items-end gap-2 shrink-0">
                <div className="flex flex-col gap-1 min-w-[200px]">
                    <label className="text-xs text-main/60">Autoridad</label>
                    <SelectBox
                        dataSource={authorities}
                        valueExpr="id"
                        displayExpr={authorityLabel}
                        searchExpr={["code", "name"]}
                        value={authorityId ?? null}
                        onValueChanged={(e) => {
                            if (!e.event) return;
                            setAuthorityId(e.value ? String(e.value) : undefined);
                            bump();
                        }}
                        searchEnabled
                        showClearButton
                        stylingMode="filled"
                        dropDownOptions={{
                            wrapperAttr: { class: "popup-menu-container" },
                        }}
                    />
                </div>
                <div className="flex flex-col gap-1 min-w-[140px]">
                    <label className="text-xs text-main/60">CUIT / tax id</label>
                    <TextBox
                        value={taxIdFilter}
                        onValueChanged={(e) => setTaxIdFilter(String(e.value ?? ""))}
                        onEnterKey={() => bump()}
                        stylingMode="filled"
                    />
                </div>
                <div className="flex flex-col gap-1 min-w-[140px]">
                    <label className="text-xs text-main/60">Vigencia</label>
                    <DateBox
                        value={asOf ?? undefined}
                        onValueChanged={(e) => {
                            setAsOf(e.value ? new Date(e.value as Date) : null);
                            bump();
                        }}
                        type="date"
                        displayFormat="dd/MM/yyyy"
                        stylingMode="filled"
                        showClearButton
                    />
                </div>
                <div className="flex flex-col gap-1 min-w-[160px]">
                    <label className="text-xs text-main/60">Lote import</label>
                    <TextBox
                        value={importBatchId}
                        onValueChanged={(e) => setImportBatchId(String(e.value ?? ""))}
                        onEnterKey={() => bump()}
                        stylingMode="filled"
                    />
                </div>
                <Button
                    text="Buscar"
                    stylingMode="outlined"
                    onClick={() => bump()}
                />
                {canModify && (
                    <Button
                        text="Importar padrón"
                        type="default"
                        stylingMode="contained"
                        onClick={openImport}
                        className="!bg-focus-300 !text-variant !rounded-dx"
                    />
                )}
            </div>

            <div className="flex-1 min-h-0">
                <GenericDataGrid
                    ref={gridRef}
                    gridId="withholding-registries-grid"
                    keyExpr="id"
                    dataSource={dataSource}
                    remoteOperations={true}
                    columns={columns}
                    export={{ enabled: true, fileName: "PadronRetenciones" }}
                    onRowDblClick={(e) => {
                        if (e.data?.id) void openDetail(String(e.data.id));
                    }}
                    actions={[
                        {
                            icon: "eyeopen",
                            hint: "Ver detalle",
                            onClick: (row: IFWithholdingRegistry) => void openDetail(row.id),
                        },
                    ]}
                />
            </div>

            <Popup
                visible={importOpen}
                onHiding={() => setImportOpen(false)}
                dragEnabled={false}
                showCloseButton={!importing}
                showTitle
                title="Importar padrón"
                width={640}
                height="auto"
                className="custom-popup"
            >
                <Position at="center" my="center" />
                <div className="flex flex-col gap-2 p-2">
                    <div className="flex flex-col gap-1">
                        <label className="text-xs text-main/60">Autoridad *</label>
                        <SelectBox
                            dataSource={authorities}
                            valueExpr="id"
                            displayExpr={authorityLabel}
                            searchExpr={["code", "name"]}
                            value={importAuthorityId || null}
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setImportAuthorityId(String(e.value || ""));
                            }}
                            searchEnabled
                            stylingMode="filled"
                            disabled={importing || !authorities.length}
                            dropDownOptions={{
                                wrapperAttr: { class: "popup-menu-container" },
                            }}
                        />
                    </div>
                    <div className="flex flex-col gap-1">
                        <label className="text-xs text-main/60">Formato</label>
                        <SelectBox
                            dataSource={REGISTRY_FORMAT_OPTIONS}
                            valueExpr="id"
                            displayExpr="name"
                            value={importFormat}
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setImportFormat(String(e.value || "generic_json"));
                            }}
                            stylingMode="filled"
                            disabled={importing}
                            dropDownOptions={{
                                wrapperAttr: { class: "popup-menu-container" },
                            }}
                        />
                    </div>
                    <div className="flex flex-col gap-1">
                        <label className="text-xs text-main/60">Archivo (opcional)</label>
                        <input
                            type="file"
                            accept=".json,.csv,.txt"
                            disabled={importing}
                            onChange={(e) =>
                                void onFileSelected(e.target.files?.[0] ?? null)
                            }
                            className="text-sm"
                        />
                    </div>
                    <div className="flex flex-col gap-1">
                        <label className="text-xs text-main/60">
                            {importFormat === "generic_json"
                                ? "JSON (array de entradas) *"
                                : "Contenido CSV *"}
                        </label>
                        <TextArea
                            value={payloadText}
                            onValueChanged={(e) => setPayloadText(String(e.value ?? ""))}
                            height={220}
                            stylingMode="filled"
                            disabled={importing}
                            placeholder={
                                importFormat === "generic_json"
                                    ? '[{"tax_id":"20123456789","rate":3,"valid_from":"2026-01-01"}]'
                                    : "Pegá el CSV completo…"
                            }
                        />
                    </div>
                </div>
                <ToolbarItem
                    widget="dxButton"
                    toolbar="bottom"
                    location="after"
                    options={{
                        text: "Cancelar",
                        onClick: () => setImportOpen(false),
                        disabled: importing,
                    }}
                />
                <ToolbarItem toolbar="bottom" location="after">
                    <Button
                        text={importing ? "Importando…" : "Importar"}
                        type="default"
                        stylingMode="contained"
                        disabled={importing}
                        onClick={() => void handleImport()}
                        className="!bg-focus-300 !text-variant !rounded-dx"
                    />
                </ToolbarItem>
            </Popup>

            <Popup
                visible={detailOpen}
                onHiding={() => setDetailOpen(false)}
                dragEnabled={false}
                showCloseButton
                showTitle
                title="Detalle padrón"
                width={480}
                height="auto"
                className="custom-popup"
            >
                <Position at="center" my="center" />
                <div className="p-3 text-sm space-y-1">
                    {detailLoading && <p className="text-main/60">Cargando…</p>}
                    {!detailLoading && detail && (
                        <>
                            <p>
                                <span className="text-main/60">Autoridad: </span>
                                {detail.authorityCode || detail.authorityId}
                            </p>
                            <p>
                                <span className="text-main/60">CUIT: </span>
                                {detail.taxId}
                                {detail.taxIdRaw ? ` (${detail.taxIdRaw})` : ""}
                            </p>
                            <p>
                                <span className="text-main/60">Tasa: </span>
                                {detail.rate} ({amountTypeLabel(detail.amountType)})
                            </p>
                            <p>
                                <span className="text-main/60">Vigencia: </span>
                                {detail.validFrom}
                                {detail.validTo ? ` → ${detail.validTo}` : ""}
                            </p>
                            <p>
                                <span className="text-main/60">Régimen: </span>
                                {detail.regimeCode || "—"}
                            </p>
                            <p>
                                <span className="text-main/60">Formato: </span>
                                {detail.sourceFormat || "—"}
                            </p>
                            <p>
                                <span className="text-main/60">Lote: </span>
                                {detail.importBatchId || "—"}
                            </p>
                            {detail.note && (
                                <p>
                                    <span className="text-main/60">Nota: </span>
                                    {detail.note}
                                </p>
                            )}
                        </>
                    )}
                </div>
            </Popup>
        </div>
    );
}
