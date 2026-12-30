"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Popup, Position, ToolbarItem } from "devextreme-react/popup";
import { DateBox } from "devextreme-react/date-box";
import { TextArea } from "devextreme-react/text-area";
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
    IFCollectionWithholdingFilingCreate,
    IFTaxAuthority,
} from "@repo/api-contracts/erp";
import { collectionWithholdingsService } from "@repo/erp-services/accountant/collectionWithholdings.service";
import { localizationService } from "@repo/erp-services/localization.service";
import {
    CollectionFilingRow,
    FILING_ADAPTER_OPTIONS,
    filingAdapterLabel,
    isFilingConfirmable,
    mapError,
    normalizeCollectionFiling,
    normalizeUnknownList,
    toIsoDate,
} from "../lib/withholdingFields";

interface Props {
    canModify: boolean;
}

/** Lotes de presentación de retenciones en cobros. */
export default function CollectionWithholdingFilingsPanel({ canModify }: Props) {
    const { token, currentCompany } = useAuth();
    const gridRef = useRef<any>(null);
    const [authorities, setAuthorities] = useState<IFTaxAuthority[]>([]);
    const [refreshVersion, setRefreshVersion] = useState(0);

    const [createOpen, setCreateOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [formAuthorityId, setFormAuthorityId] = useState("");
    const [formDateFrom, setFormDateFrom] = useState<Date | null>(null);
    const [formDateTo, setFormDateTo] = useState<Date | null>(null);
    const [formAdapterKey, setFormAdapterKey] = useState<string | null>(null);

    const [detailOpen, setDetailOpen] = useState(false);
    const [detail, setDetail] = useState<CollectionFilingRow | null>(null);
    const [detailLoading, setDetailLoading] = useState(false);
    const [confirming, setConfirming] = useState(false);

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
                        const raw = await collectionWithholdingsService.getFilings(
                            {
                                limit: loadOptions.take || 50,
                                offset: loadOptions.skip || 0,
                            },
                            token,
                            currentCompany.id
                        );
                        const normalized = normalizeUnknownList(
                            raw,
                            normalizeCollectionFiling
                        );
                        return {
                            data: normalized.items,
                            totalCount: normalized.total,
                        };
                    } catch (error) {
                        notify(
                            mapError(error, "No se pudieron cargar los lotes de cobro"),
                            "error",
                            3500
                        );
                        return { data: [], totalCount: 0 };
                    }
                },
            }),
        [token, currentCompany?.id, refreshVersion]
    );

    const openCreate = () => {
        setFormAuthorityId("");
        setFormDateFrom(null);
        setFormDateTo(null);
        setFormAdapterKey(null);
        setCreateOpen(true);
    };

    const openDetail = async (id: string) => {
        if (!token || !currentCompany?.id) return;
        setDetailOpen(true);
        setDetail(null);
        setDetailLoading(true);
        try {
            const raw = await collectionWithholdingsService.getFilingById(
                id,
                token,
                currentCompany.id
            );
            setDetail(normalizeCollectionFiling(raw));
        } catch (error) {
            notify(mapError(error, "No se pudo cargar el lote"), "error", 3500);
            setDetailOpen(false);
        } finally {
            setDetailLoading(false);
        }
    };

    const handleCreate = async () => {
        if (!token || !currentCompany?.id || !canModify) return;
        if (!formAuthorityId || !formDateFrom || !formDateTo) {
            notify("Autoridad, desde y hasta son obligatorios", "warning", 3000);
            return;
        }
        setSaving(true);
        try {
            const payload: IFCollectionWithholdingFilingCreate = {
                authorityId: formAuthorityId,
                dateFrom: toIsoDate(formDateFrom)!,
                dateTo: toIsoDate(formDateTo)!,
                adapterKey: formAdapterKey || null,
            };
            const created = await collectionWithholdingsService.createFiling(
                payload,
                token,
                currentCompany.id
            );
            notify("Lote de cobro creado", "success", 2500);
            setCreateOpen(false);
            bump();
            const row = normalizeCollectionFiling(created);
            if (row?.id) void openDetail(row.id);
        } catch (error) {
            notify(mapError(error, "No se pudo crear el lote"), "error", 4000);
        } finally {
            setSaving(false);
        }
    };

    const confirm = async (id: string) => {
        if (!token || !currentCompany?.id || !canModify) return;
        const updated = await collectionWithholdingsService.confirmFiling(
            id,
            token,
            currentCompany.id
        );
        notify("Lote confirmado", "success", 2500);
        bump();
        return normalizeCollectionFiling(updated);
    };

    const handleConfirmDetail = async () => {
        if (!detail) return;
        setConfirming(true);
        try {
            const updated = await confirm(detail.id);
            if (updated) setDetail(updated);
        } catch (error) {
            notify(mapError(error, "No se pudo confirmar el lote"), "error", 4000);
        } finally {
            setConfirming(false);
        }
    };

    const columns: IGenericDataGridColumn[] = useMemo(
        () => [
            {
                dataField: "authorityCode",
                caption: "Autoridad",
                width: 110,
                calculateCellValue: (row: CollectionFilingRow) =>
                    row.authorityCode ||
                    authorities.find((a) => a.id === row.authorityId)?.code ||
                    "—",
            },
            {
                dataField: "adapterKey",
                caption: "Adapter",
                width: 130,
                calculateCellValue: (row: CollectionFilingRow) =>
                    filingAdapterLabel(row.adapterKey),
            },
            { dataField: "dateFrom", caption: "Desde", width: 110 },
            { dataField: "dateTo", caption: "Hasta", width: 110 },
            { dataField: "state", caption: "Estado", width: 110 },
            {
                dataField: "certificateCount",
                caption: "Certificados",
                width: 110,
                dataType: "number",
            },
            { dataField: "createdAt", caption: "Creado", width: 150 },
            { dataField: "confirmedAt", caption: "Confirmado", width: 150 },
        ],
        [authorities]
    );

    return (
        <div className="flex flex-col w-full h-full min-h-0 gap-2 p-1">
            <div className="flex flex-wrap items-end gap-2 shrink-0">
                <Button text="Actualizar" stylingMode="outlined" onClick={() => bump()} />
            </div>

            <div className="flex-1 min-h-0">
                <GenericDataGrid
                    ref={gridRef}
                    gridId="collection-withholding-filings-grid"
                    keyExpr="id"
                    dataSource={dataSource}
                    remoteOperations={true}
                    columns={columns}
                    export={{ enabled: true, fileName: "LotesRetencionCobro" }}
                    onRowDblClick={(e) => {
                        if (e.data?.id) void openDetail(String(e.data.id));
                    }}
                    editing={{
                        allowAdding: canModify,
                        allowUpdating: false,
                        allowDeleting: false,
                        useIcons: true,
                        onAdd: openCreate,
                    }}
                    actions={[
                        {
                            icon: "eyeopen",
                            hint: "Ver detalle",
                            onClick: (row: CollectionFilingRow) => void openDetail(row.id),
                        },
                        {
                            icon: "check",
                            hint: "Confirmar",
                            visible: (row: CollectionFilingRow) =>
                                canModify && isFilingConfirmable(row.state),
                            onClick: async (row: CollectionFilingRow) => {
                                try {
                                    await confirm(row.id);
                                } catch (error) {
                                    notify(
                                        mapError(error, "No se pudo confirmar"),
                                        "error",
                                        4000
                                    );
                                }
                            },
                        },
                    ]}
                />
            </div>

            <Popup
                visible={createOpen}
                onHiding={() => setCreateOpen(false)}
                dragEnabled={false}
                showCloseButton={!saving}
                showTitle
                title="Nuevo lote de cobro"
                width={520}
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
                            value={formAuthorityId || null}
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                const next = String(e.value || "");
                                setFormAuthorityId(next);
                                const auth = authorities.find((a) => a.id === next);
                                if (auth?.filingAdapterKey) {
                                    setFormAdapterKey(auth.filingAdapterKey);
                                }
                            }}
                            searchEnabled
                            stylingMode="filled"
                            disabled={saving || !authorities.length}
                            dropDownOptions={{
                                wrapperAttr: { class: "popup-menu-container" },
                            }}
                        />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        <div className="flex flex-col gap-1">
                            <label className="text-xs text-main/60">Desde *</label>
                            <DateBox
                                value={formDateFrom ?? undefined}
                                onValueChanged={(e) =>
                                    setFormDateFrom(
                                        e.value ? new Date(e.value as Date) : null
                                    )
                                }
                                type="date"
                                displayFormat="dd/MM/yyyy"
                                stylingMode="filled"
                                disabled={saving}
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <label className="text-xs text-main/60">Hasta *</label>
                            <DateBox
                                value={formDateTo ?? undefined}
                                onValueChanged={(e) =>
                                    setFormDateTo(
                                        e.value ? new Date(e.value as Date) : null
                                    )
                                }
                                type="date"
                                displayFormat="dd/MM/yyyy"
                                stylingMode="filled"
                                disabled={saving}
                            />
                        </div>
                    </div>
                    <div className="flex flex-col gap-1">
                        <label className="text-xs text-main/60">Adapter</label>
                        <SelectBox
                            dataSource={FILING_ADAPTER_OPTIONS}
                            valueExpr="id"
                            displayExpr="name"
                            value={formAdapterKey}
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setFormAdapterKey(e.value ? String(e.value) : null);
                            }}
                            showClearButton
                            stylingMode="filled"
                            disabled={saving}
                            dropDownOptions={{
                                wrapperAttr: { class: "popup-menu-container" },
                            }}
                        />
                    </div>
                </div>
                <ToolbarItem
                    widget="dxButton"
                    toolbar="bottom"
                    location="after"
                    options={{
                        text: "Cancelar",
                        onClick: () => setCreateOpen(false),
                        disabled: saving,
                    }}
                />
                <ToolbarItem toolbar="bottom" location="after">
                    <Button
                        text={saving ? "Creando…" : "Crear"}
                        type="default"
                        stylingMode="contained"
                        disabled={saving}
                        onClick={() => void handleCreate()}
                        className="!bg-focus-300 !text-variant !rounded-dx"
                    />
                </ToolbarItem>
            </Popup>

            <Popup
                visible={detailOpen}
                onHiding={() => setDetailOpen(false)}
                dragEnabled={false}
                showCloseButton={!confirming}
                showTitle
                title="Detalle lote de cobro"
                width={640}
                height="auto"
                className="custom-popup"
            >
                <Position at="center" my="center" />
                <div className="p-3 text-sm space-y-2 max-h-[70vh] overflow-y-auto">
                    {detailLoading && <p className="text-main/60">Cargando…</p>}
                    {!detailLoading && detail && (
                        <>
                            <p>
                                <span className="text-main/60">Autoridad: </span>
                                {detail.authorityCode || detail.authorityId}
                            </p>
                            <p>
                                <span className="text-main/60">Adapter: </span>
                                {filingAdapterLabel(detail.adapterKey)}
                            </p>
                            <p>
                                <span className="text-main/60">Período: </span>
                                {detail.dateFrom || "—"} → {detail.dateTo || "—"}
                            </p>
                            <p>
                                <span className="text-main/60">Estado: </span>
                                {detail.state || "—"}
                            </p>
                            <p>
                                <span className="text-main/60">Certificados: </span>
                                {detail.certificateCount ?? "—"}
                            </p>
                            {detail.contentText && (
                                <div className="flex flex-col gap-1">
                                    <label className="text-xs text-main/60">
                                        Contenido
                                        {detail.contentContentType
                                            ? ` (${detail.contentContentType})`
                                            : ""}
                                    </label>
                                    <TextArea
                                        value={detail.contentText}
                                        readOnly
                                        height={180}
                                        stylingMode="filled"
                                    />
                                </div>
                            )}
                        </>
                    )}
                </div>
                {detail && canModify && isFilingConfirmable(detail.state) && (
                    <ToolbarItem toolbar="bottom" location="after">
                        <Button
                            text={confirming ? "Confirmando…" : "Confirmar lote"}
                            type="default"
                            stylingMode="contained"
                            disabled={confirming || detailLoading}
                            onClick={() => void handleConfirmDetail()}
                            className="!bg-focus-300 !text-variant !rounded-dx"
                        />
                    </ToolbarItem>
                )}
            </Popup>
        </div>
    );
}
