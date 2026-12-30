"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Popup, Position, ToolbarItem } from "devextreme-react/popup";
import { TextBox } from "devextreme-react/text-box";
import { DateBox } from "devextreme-react/date-box";
import TagBox from "devextreme-react/tag-box";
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
    IFAccountingPaymentMethod,
    IFCollectionWithholdingRemittanceCreate,
    IFTaxAuthority,
} from "@repo/api-contracts/erp";
import { collectionWithholdingsService } from "@repo/erp-services/accountant/collectionWithholdings.service";
import { accountingPaymentMethodsService } from "@repo/erp-services/accountant/accountingPaymentMethods.service";
import { localizationService } from "@repo/erp-services/localization.service";
import {
    CollectionRemittanceRow,
    isRemittanceAuthorizable,
    mapError,
    normalizeCollectionRemittance,
    normalizeUnknownList,
    toIsoDate,
} from "../lib/withholdingFields";

interface Props {
    canModify: boolean;
}

/** Remisiones de retenciones en cobros. */
export default function CollectionWithholdingRemittancesPanel({ canModify }: Props) {
    const { token, currentCompany } = useAuth();
    const gridRef = useRef<any>(null);
    const [authorities, setAuthorities] = useState<IFTaxAuthority[]>([]);
    const [paymentMethods, setPaymentMethods] = useState<IFAccountingPaymentMethod[]>([]);
    const [refreshVersion, setRefreshVersion] = useState(0);

    const [createOpen, setCreateOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [formAuthorityId, setFormAuthorityId] = useState("");
    const [formPaymentMethodId, setFormPaymentMethodId] = useState("");
    const [formCertificateIds, setFormCertificateIds] = useState<string[]>([]);
    const [formRemittanceDate, setFormRemittanceDate] = useState<Date | null>(new Date());
    const [formReference, setFormReference] = useState("");

    const [detailOpen, setDetailOpen] = useState(false);
    const [detail, setDetail] = useState<CollectionRemittanceRow | null>(null);
    const [detailLoading, setDetailLoading] = useState(false);
    const [authorizing, setAuthorizing] = useState(false);

    const countryCode =
        (currentCompany as { countryCode?: string; country_code?: string } | null)
            ?.countryCode ||
        (currentCompany as { countryCode?: string; country_code?: string } | null)
            ?.country_code ||
        "AR";

    useEffect(() => {
        if (!token || !currentCompany?.id) return;
        void Promise.all([
            localizationService
                .getTaxAuthorities({ countryCode }, token, currentCompany.id)
                .catch(() => []),
            accountingPaymentMethodsService
                .getAll({ activeOnly: true }, token, currentCompany.id)
                .then((res) => res.items || [])
                .catch(() => []),
        ]).then(([auths, methods]) => {
            setAuthorities(auths);
            setPaymentMethods(methods);
        });
    }, [token, currentCompany?.id, countryCode]);

    const authorityLabel = (item: IFTaxAuthority) =>
        item ? `${item.code} · ${item.name}` : "";
    const methodLabel = (item: IFAccountingPaymentMethod) =>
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
                        const raw = await collectionWithholdingsService.getRemittances(
                            {
                                limit: loadOptions.take || 50,
                                offset: loadOptions.skip || 0,
                            },
                            token,
                            currentCompany.id
                        );
                        const normalized = normalizeUnknownList(
                            raw,
                            normalizeCollectionRemittance
                        );
                        return {
                            data: normalized.items,
                            totalCount: normalized.total,
                        };
                    } catch (error) {
                        notify(
                            mapError(error, "No se pudieron cargar las remisiones de cobro"),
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
        setFormPaymentMethodId("");
        setFormCertificateIds([]);
        setFormRemittanceDate(new Date());
        setFormReference("");
        setCreateOpen(true);
    };

    const openDetail = async (id: string) => {
        if (!token || !currentCompany?.id) return;
        setDetailOpen(true);
        setDetail(null);
        setDetailLoading(true);
        try {
            const raw = await collectionWithholdingsService.getRemittanceById(
                id,
                token,
                currentCompany.id
            );
            setDetail(normalizeCollectionRemittance(raw));
        } catch (error) {
            notify(mapError(error, "No se pudo cargar la remisión"), "error", 3500);
            setDetailOpen(false);
        } finally {
            setDetailLoading(false);
        }
    };

    const handleCreate = async () => {
        if (!token || !currentCompany?.id || !canModify) return;
        if (!formAuthorityId || !formPaymentMethodId) {
            notify("Autoridad y medio de pago son obligatorios", "warning", 3000);
            return;
        }
        setSaving(true);
        try {
            const payload: IFCollectionWithholdingRemittanceCreate = {
                authorityId: formAuthorityId,
                paymentMethodId: formPaymentMethodId,
                certificateIds: formCertificateIds.length
                    ? formCertificateIds
                    : undefined,
                remittanceDate: toIsoDate(formRemittanceDate),
                reference: formReference.trim() || null,
            };
            const created = await collectionWithholdingsService.createRemittance(
                payload,
                token,
                currentCompany.id
            );
            notify("Remisión de cobro creada", "success", 2500);
            setCreateOpen(false);
            bump();
            const row = normalizeCollectionRemittance(created);
            if (row?.id) void openDetail(row.id);
        } catch (error) {
            notify(mapError(error, "No se pudo crear la remisión"), "error", 4000);
        } finally {
            setSaving(false);
        }
    };

    const authorize = async (id: string) => {
        if (!token || !currentCompany?.id || !canModify) return;
        const updated = await collectionWithholdingsService.authorizeRemittance(
            id,
            token,
            currentCompany.id
        );
        notify("Remisión autorizada", "success", 2500);
        bump();
        return normalizeCollectionRemittance(updated);
    };

    const handleAuthorizeDetail = async () => {
        if (!detail) return;
        setAuthorizing(true);
        try {
            const updated = await authorize(detail.id);
            if (updated) setDetail(updated);
        } catch (error) {
            notify(mapError(error, "No se pudo autorizar"), "error", 4000);
        } finally {
            setAuthorizing(false);
        }
    };

    const columns: IGenericDataGridColumn[] = useMemo(
        () => [
            {
                dataField: "authorityCode",
                caption: "Autoridad",
                width: 110,
                calculateCellValue: (row: CollectionRemittanceRow) =>
                    row.authorityCode ||
                    authorities.find((a) => a.id === row.authorityId)?.code ||
                    "—",
            },
            {
                dataField: "paymentMethodId",
                caption: "Medio",
                width: 140,
                calculateCellValue: (row: CollectionRemittanceRow) => {
                    const m = paymentMethods.find((p) => p.id === row.paymentMethodId);
                    return m ? `${m.code} · ${m.name}` : row.paymentMethodId || "—";
                },
            },
            { dataField: "amount", caption: "Monto", width: 110 },
            { dataField: "state", caption: "Estado", width: 110 },
            { dataField: "remittanceDate", caption: "Fecha", width: 110 },
            { dataField: "reference", caption: "Referencia", width: 140 },
            { dataField: "authorizedAt", caption: "Autorizada", width: 150 },
        ],
        [authorities, paymentMethods]
    );

    return (
        <div className="flex flex-col w-full h-full min-h-0 gap-2 p-1">
            <div className="flex flex-wrap items-end gap-2 shrink-0">
                <Button text="Actualizar" stylingMode="outlined" onClick={() => bump()} />
            </div>

            <div className="flex-1 min-h-0">
                <GenericDataGrid
                    ref={gridRef}
                    gridId="collection-withholding-remittances-grid"
                    keyExpr="id"
                    dataSource={dataSource}
                    remoteOperations={true}
                    columns={columns}
                    export={{ enabled: true, fileName: "RemisionesRetencionCobro" }}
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
                            onClick: (row: CollectionRemittanceRow) =>
                                void openDetail(row.id),
                        },
                        {
                            icon: "check",
                            hint: "Autorizar",
                            visible: (row: CollectionRemittanceRow) =>
                                canModify && isRemittanceAuthorizable(row.state),
                            onClick: async (row: CollectionRemittanceRow) => {
                                try {
                                    await authorize(row.id);
                                } catch (error) {
                                    notify(
                                        mapError(error, "No se pudo autorizar"),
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
                title="Nueva remisión de cobro"
                width={560}
                height="auto"
                className="custom-popup"
            >
                <Position at="center" my="center" />
                <div className="flex flex-col gap-2 p-2 max-h-[70vh] overflow-y-auto">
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
                                setFormAuthorityId(String(e.value || ""));
                            }}
                            searchEnabled
                            stylingMode="filled"
                            disabled={saving || !authorities.length}
                            dropDownOptions={{
                                wrapperAttr: { class: "popup-menu-container" },
                            }}
                        />
                    </div>
                    <div className="flex flex-col gap-1">
                        <label className="text-xs text-main/60">Medio de pago *</label>
                        <SelectBox
                            dataSource={paymentMethods}
                            valueExpr="id"
                            displayExpr={methodLabel}
                            searchExpr={["code", "name"]}
                            value={formPaymentMethodId || null}
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setFormPaymentMethodId(String(e.value || ""));
                            }}
                            searchEnabled
                            stylingMode="filled"
                            disabled={saving || !paymentMethods.length}
                            dropDownOptions={{
                                wrapperAttr: { class: "popup-menu-container" },
                            }}
                        />
                    </div>
                    <div className="flex flex-col gap-1">
                        <label className="text-xs text-main/60">
                            IDs de certificados (opcionales)
                        </label>
                        <TagBox
                            value={formCertificateIds}
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setFormCertificateIds(
                                    Array.isArray(e.value)
                                        ? e.value.map((v: string) => String(v))
                                        : []
                                );
                            }}
                            acceptCustomValue
                            stylingMode="filled"
                            disabled={saving}
                            placeholder="Enter para agregar id"
                        />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        <div className="flex flex-col gap-1">
                            <label className="text-xs text-main/60">Fecha</label>
                            <DateBox
                                value={formRemittanceDate ?? undefined}
                                onValueChanged={(e) =>
                                    setFormRemittanceDate(
                                        e.value ? new Date(e.value as Date) : null
                                    )
                                }
                                type="date"
                                displayFormat="dd/MM/yyyy"
                                stylingMode="filled"
                                disabled={saving}
                                showClearButton
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <label className="text-xs text-main/60">Referencia</label>
                            <TextBox
                                value={formReference}
                                onValueChanged={(e) =>
                                    setFormReference(String(e.value ?? ""))
                                }
                                stylingMode="filled"
                                disabled={saving}
                            />
                        </div>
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
                showCloseButton={!authorizing}
                showTitle
                title="Detalle remisión de cobro"
                width={520}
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
                                <span className="text-main/60">Medio: </span>
                                {paymentMethods.find(
                                    (m) => m.id === detail.paymentMethodId
                                )
                                    ? methodLabel(
                                          paymentMethods.find(
                                              (m) => m.id === detail.paymentMethodId
                                          )!
                                      )
                                    : detail.paymentMethodId || "—"}
                            </p>
                            <p>
                                <span className="text-main/60">Monto: </span>
                                {detail.amount || "—"}
                            </p>
                            <p>
                                <span className="text-main/60">Estado: </span>
                                {detail.state || "—"}
                            </p>
                            <p>
                                <span className="text-main/60">Fecha: </span>
                                {detail.remittanceDate || "—"}
                            </p>
                            <p>
                                <span className="text-main/60">Referencia: </span>
                                {detail.reference || "—"}
                            </p>
                            <p>
                                <span className="text-main/60">Certificados: </span>
                                {detail.certificateIds.length}
                            </p>
                            {detail.accountMoveId && (
                                <p>
                                    <span className="text-main/60">Asiento: </span>
                                    {detail.accountMoveId}
                                </p>
                            )}
                            {detail.authorizedAt && (
                                <p>
                                    <span className="text-main/60">Autorizada: </span>
                                    {detail.authorizedAt}
                                </p>
                            )}
                        </>
                    )}
                </div>
                {detail &&
                    canModify &&
                    isRemittanceAuthorizable(detail.state) && (
                        <ToolbarItem toolbar="bottom" location="after">
                            <Button
                                text={authorizing ? "Autorizando…" : "Autorizar"}
                                type="default"
                                stylingMode="contained"
                                disabled={authorizing || detailLoading}
                                onClick={() => void handleAuthorizeDetail()}
                                className="!bg-focus-300 !text-variant !rounded-dx"
                            />
                        </ToolbarItem>
                    )}
            </Popup>
        </div>
    );
}
