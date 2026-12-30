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
    IFTaxAuthority,
    IFWithholdingCertificate,
    IFWithholdingRemittance,
    IFWithholdingRemittanceCreate,
} from "@repo/api-contracts/erp";
import { withholdingsService } from "@repo/erp-services/accountant/withholdings.service";
import { accountingPaymentMethodsService } from "@repo/erp-services/accountant/accountingPaymentMethods.service";
import { localizationService } from "@repo/erp-services/localization.service";
import {
    isRemittanceAuthorizable,
    mapError,
    toIsoDate,
} from "../lib/withholdingFields";

interface Props {
    canModify: boolean;
}

/** Remisiones de pasivo de retenciones. */
export default function WithholdingRemittancesPanel({ canModify }: Props) {
    const { token, currentCompany } = useAuth();
    const gridRef = useRef<any>(null);
    const [authorities, setAuthorities] = useState<IFTaxAuthority[]>([]);
    const [paymentMethods, setPaymentMethods] = useState<IFAccountingPaymentMethod[]>([]);
    const [authorityId, setAuthorityId] = useState<string | undefined>();
    const [refreshVersion, setRefreshVersion] = useState(0);

    const [createOpen, setCreateOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [formAuthorityId, setFormAuthorityId] = useState("");
    const [formPaymentMethodId, setFormPaymentMethodId] = useState("");
    const [formCertificateIds, setFormCertificateIds] = useState<string[]>([]);
    const [formRemittanceDate, setFormRemittanceDate] = useState<Date | null>(new Date());
    const [formReference, setFormReference] = useState("");
    const [certificates, setCertificates] = useState<IFWithholdingCertificate[]>([]);
    const [certsLoading, setCertsLoading] = useState(false);

    const [detailOpen, setDetailOpen] = useState(false);
    const [detail, setDetail] = useState<IFWithholdingRemittance | null>(null);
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

    useEffect(() => {
        if (!token || !currentCompany?.id || !formAuthorityId || !createOpen) {
            setCertificates([]);
            return;
        }
        setCertsLoading(true);
        withholdingsService
            .getCertificates(
                { authorityId: formAuthorityId, limit: 200, offset: 0 },
                token,
                currentCompany.id
            )
            .then((res) => setCertificates(res.items || []))
            .catch(() => setCertificates([]))
            .finally(() => setCertsLoading(false));
    }, [token, currentCompany?.id, formAuthorityId, createOpen]);

    const authorityLabel = (item: IFTaxAuthority) =>
        item ? `${item.code} · ${item.name}` : "";
    const methodLabel = (item: IFAccountingPaymentMethod) =>
        item ? `${item.code} · ${item.name}` : "";
    const certLabel = (item: IFWithholdingCertificate) =>
        item
            ? `${item.certificateNumber || item.id.slice(0, 8)} · ${item.amount}`
            : "";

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
                        const res = await withholdingsService.getRemittances(
                            {
                                authorityId,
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
                        notify(
                            mapError(error, "No se pudieron cargar las remisiones"),
                            "error",
                            3500
                        );
                        return { data: [], totalCount: 0 };
                    }
                },
            }),
        [token, currentCompany?.id, authorityId, refreshVersion]
    );

    const openCreate = () => {
        setFormAuthorityId(authorityId || "");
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
            const row = await withholdingsService.getRemittanceById(
                id,
                token,
                currentCompany.id
            );
            setDetail(row);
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
            const payload: IFWithholdingRemittanceCreate = {
                companyId: currentCompany.id,
                authorityId: formAuthorityId,
                paymentMethodId: formPaymentMethodId,
                certificateIds: formCertificateIds.length
                    ? formCertificateIds
                    : undefined,
                remittanceDate: toIsoDate(formRemittanceDate),
                reference: formReference.trim() || null,
            };
            const created = await withholdingsService.createRemittance(payload, token);
            notify("Remisión creada (draft)", "success", 2500);
            setCreateOpen(false);
            bump();
            void openDetail(created.id);
        } catch (error) {
            notify(mapError(error, "No se pudo crear la remisión"), "error", 4000);
        } finally {
            setSaving(false);
        }
    };

    const authorize = async (id: string) => {
        if (!token || !currentCompany?.id || !canModify) return;
        const updated = await withholdingsService.authorizeRemittance(
            id,
            token,
            currentCompany.id
        );
        notify("Remisión autorizada", "success", 2500);
        bump();
        return updated;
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
                calculateCellValue: (row: IFWithholdingRemittance) =>
                    row.authorityCode ||
                    authorities.find((a) => a.id === row.authorityId)?.code ||
                    "—",
            },
            {
                dataField: "paymentMethodId",
                caption: "Medio",
                width: 140,
                calculateCellValue: (row: IFWithholdingRemittance) => {
                    const m = paymentMethods.find((p) => p.id === row.paymentMethodId);
                    return m ? `${m.code} · ${m.name}` : row.paymentMethodId;
                },
            },
            { dataField: "amount", caption: "Monto", width: 110, dataType: "number" },
            { dataField: "state", caption: "Estado", width: 110 },
            {
                dataField: "remittanceDate",
                caption: "Fecha",
                width: 110,
                dataType: "date",
            },
            { dataField: "reference", caption: "Referencia", width: 140 },
            {
                dataField: "authorizedAt",
                caption: "Autorizada",
                width: 150,
                dataType: "datetime",
            },
        ],
        [authorities, paymentMethods]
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
                <Button text="Buscar" stylingMode="outlined" onClick={() => bump()} />
            </div>

            <div className="flex-1 min-h-0">
                <GenericDataGrid
                    ref={gridRef}
                    gridId="withholding-remittances-grid"
                    keyExpr="id"
                    dataSource={dataSource}
                    remoteOperations={true}
                    columns={columns}
                    export={{ enabled: true, fileName: "RemisionesRetencion" }}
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
                            onClick: (row: IFWithholdingRemittance) =>
                                void openDetail(row.id),
                        },
                        {
                            icon: "check",
                            hint: "Autorizar",
                            visible: (row: IFWithholdingRemittance) =>
                                canModify && isRemittanceAuthorizable(row.state),
                            onClick: async (row: IFWithholdingRemittance) => {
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
                title="Nueva remisión"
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
                                setFormCertificateIds([]);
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
                        <label className="text-xs text-main/60">Certificados</label>
                        <TagBox
                            dataSource={certificates}
                            valueExpr="id"
                            displayExpr={certLabel}
                            value={formCertificateIds}
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setFormCertificateIds(
                                    Array.isArray(e.value)
                                        ? e.value.map((v: string) => String(v))
                                        : []
                                );
                            }}
                            searchEnabled
                            showSelectionControls
                            applyValueMode="useButtons"
                            stylingMode="filled"
                            disabled={saving || !formAuthorityId || certsLoading}
                            placeholder={
                                certsLoading
                                    ? "Cargando certificados…"
                                    : formAuthorityId
                                      ? "Opcional — seleccionar certificados"
                                      : "Elegí autoridad primero"
                            }
                            dropDownOptions={{
                                wrapperAttr: { class: "popup-menu-container" },
                            }}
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
                title="Detalle remisión"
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
                                    : detail.paymentMethodId}
                            </p>
                            <p>
                                <span className="text-main/60">Monto: </span>
                                {detail.amount}
                            </p>
                            <p>
                                <span className="text-main/60">Estado: </span>
                                {detail.state}
                            </p>
                            <p>
                                <span className="text-main/60">Fecha: </span>
                                {detail.remittanceDate}
                            </p>
                            <p>
                                <span className="text-main/60">Referencia: </span>
                                {detail.reference || "—"}
                            </p>
                            <p>
                                <span className="text-main/60">Certificados: </span>
                                {detail.certificateIds?.length || 0}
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
