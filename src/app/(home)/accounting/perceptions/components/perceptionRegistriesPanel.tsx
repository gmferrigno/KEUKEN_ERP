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
import { IFPerceptionRegistryImport, IFTaxAuthority } from "@repo/api-contracts/erp";
import { perceptionsService } from "@repo/erp-services/accountant/perceptions.service";
import { localizationService } from "@repo/erp-services/localization.service";
import {
    PERCEPTION_SOURCE_FORMAT_OPTIONS,
    PerceptionRegistryRow,
    mapError,
    normalizePerceptionRegistryEntry,
    normalizePerceptionRegistryList,
    summarizeUnknownResult,
    toIsoDate,
} from "../lib/perceptionFields";

interface Props {
    canModify: boolean;
}

/** Consulta e importación de padrón de percepciones. */
export default function PerceptionRegistriesPanel({ canModify }: Props) {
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
    const [detail, setDetail] = useState<PerceptionRegistryRow | null>(null);
    const [detailLoading, setDetailLoading] = useState(false);
    const [importResultText, setImportResultText] = useState<string | null>(null);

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
                        const raw = await perceptionsService.getRegistries(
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
                        const normalized = normalizePerceptionRegistryList(raw);
                        return {
                            data: normalized.items,
                            totalCount: normalized.total,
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
            const raw = await perceptionsService.getRegistryById(
                id,
                token,
                currentCompany.id
            );
            setDetail(normalizePerceptionRegistryEntry(raw));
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
        setImportResultText(null);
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

        let payload: IFPerceptionRegistryImport["payload"] = payloadText;
        if (importFormat === "generic_json") {
            try {
                payload = JSON.parse(payloadText);
            } catch {
                notify("JSON inválido", "warning", 2500);
                return;
            }
        }

        setImporting(true);
        try {
            const result = await perceptionsService.importRegistry(
                {
                    authorityId: importAuthorityId,
                    sourceFormat: importFormat,
                    payload,
                },
                token,
                currentCompany.id
            );
            setImportResultText(summarizeUnknownResult(result));
            notify("Padrón importado", "success", 3000);
            const batch =
                (result as { import_batch_id?: string; importBatchId?: string } | null)
                    ?.importBatchId ||
                (result as { import_batch_id?: string } | null)?.import_batch_id;
            if (batch) setImportBatchId(String(batch));
            setAuthorityId(importAuthorityId);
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
        if (file.name.toLowerCase().endsWith(".csv") && importFormat === "generic_json") {
            setImportFormat("arba_csv");
        }
    };

    const columns: IGenericDataGridColumn[] = useMemo(
        () => [
            {
                dataField: "authorityCode",
                caption: "Autoridad",
                width: 110,
                calculateCellValue: (row: PerceptionRegistryRow) =>
                    row.authorityCode ||
                    authorities.find((a) => a.id === row.authorityId)?.code ||
                    "—",
            },
            { dataField: "taxId", caption: "CUIT / tax id", width: 130 },
            { dataField: "rate", caption: "Tasa", width: 90 },
            { dataField: "amountType", caption: "Tipo", width: 100 },
            { dataField: "validFrom", caption: "Desde", width: 110 },
            { dataField: "validTo", caption: "Hasta", width: 110 },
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
                <Button text="Buscar" stylingMode="outlined" onClick={() => bump()} />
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
                    gridId="perception-registries-grid"
                    keyExpr="id"
                    dataSource={dataSource}
                    remoteOperations={true}
                    columns={columns}
                    export={{ enabled: true, fileName: "PadronPercepciones" }}
                    onRowDblClick={(e) => {
                        if (e.data?.id) void openDetail(String(e.data.id));
                    }}
                    actions={[
                        {
                            icon: "eyeopen",
                            hint: "Ver detalle",
                            onClick: (row: PerceptionRegistryRow) => void openDetail(row.id),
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
                title="Importar padrón de percepciones"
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
                            dataSource={PERCEPTION_SOURCE_FORMAT_OPTIONS}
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
                        <label className="text-xs text-main/60">Contenido *</label>
                        <TextArea
                            value={payloadText}
                            onValueChanged={(e) => setPayloadText(String(e.value ?? ""))}
                            height={220}
                            stylingMode="filled"
                            disabled={importing}
                        />
                    </div>
                    {importResultText && (
                        <div className="flex flex-col gap-1">
                            <label className="text-xs text-main/60">Resultado</label>
                            <TextArea
                                value={importResultText}
                                readOnly
                                height={120}
                                stylingMode="filled"
                            />
                        </div>
                    )}
                </div>
                <ToolbarItem
                    widget="dxButton"
                    toolbar="bottom"
                    location="after"
                    options={{
                        text: "Cerrar",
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
                                {detail.authorityCode || detail.authorityId || "—"}
                            </p>
                            <p>
                                <span className="text-main/60">CUIT: </span>
                                {detail.taxId}
                                {detail.taxIdRaw ? ` (${detail.taxIdRaw})` : ""}
                            </p>
                            <p>
                                <span className="text-main/60">Tasa: </span>
                                {detail.rate || "—"}
                                {detail.amountType ? ` (${detail.amountType})` : ""}
                            </p>
                            <p>
                                <span className="text-main/60">Vigencia: </span>
                                {detail.validFrom || "—"}
                                {detail.validTo ? ` → ${detail.validTo}` : ""}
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
