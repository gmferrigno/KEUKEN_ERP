"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Popup, Position, ToolbarItem } from "devextreme-react/popup";
import { TextBox } from "devextreme-react/text-box";
import { NumberBox } from "devextreme-react/number-box";
import { DateBox } from "devextreme-react/date-box";
import { CheckBox } from "devextreme-react/check-box";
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
    IFWithholdingExclusion,
    IFWithholdingExclusionCreate,
    IFWithholdingExclusionUpdate,
} from "@repo/api-contracts/erp";
import { withholdingsService } from "@repo/erp-services/accountant/withholdings.service";
import { localizationService } from "@repo/erp-services/localization.service";
import { providerService } from "@repo/erp-services/location_services/provider.service";
import {
    AMOUNT_TYPE_OPTIONS,
    amountTypeLabel,
    mapError,
    toIsoDate,
} from "../lib/withholdingFields";

interface Props {
    canModify: boolean;
}

/** ABM de exclusiones / no retención. */
export default function WithholdingExclusionsPanel({ canModify }: Props) {
    const { token, currentCompany } = useAuth();
    const gridRef = useRef<any>(null);
    const [authorities, setAuthorities] = useState<IFTaxAuthority[]>([]);
    const [authorityId, setAuthorityId] = useState<string | undefined>();
    const [taxIdFilter, setTaxIdFilter] = useState("");
    const [includeInactive, setIncludeInactive] = useState(true);
    const [asOf, setAsOf] = useState<Date | null>(null);
    const [refreshVersion, setRefreshVersion] = useState(0);

    const [modalOpen, setModalOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [editing, setEditing] = useState<IFWithholdingExclusion | null>(null);

    const [formAuthorityId, setFormAuthorityId] = useState("");
    const [formTaxId, setFormTaxId] = useState("");
    const [formTaxIdRaw, setFormTaxIdRaw] = useState("");
    const [formRate, setFormRate] = useState<number | null>(null);
    const [formAmountType, setFormAmountType] = useState("percent");
    const [formValidFrom, setFormValidFrom] = useState<Date | null>(new Date());
    const [formValidTo, setFormValidTo] = useState<Date | null>(null);
    const [formCertificateNumber, setFormCertificateNumber] = useState("");
    const [formSupplierId, setFormSupplierId] = useState<string | null>(null);
    const [formNote, setFormNote] = useState("");
    const [formActive, setFormActive] = useState(true);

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

    const suppliersStore = useMemo(
        () =>
            new CustomStore({
                key: "id",
                load: async (opts: any) => {
                    if (!token || !currentCompany?.id) return { data: [], totalCount: 0 };
                    const res = await providerService.getOptions(
                        {
                            q: opts.searchValue,
                            limit: 50,
                            offset: opts.skip || 0,
                            companyId: currentCompany.id,
                        },
                        token
                    );
                    return { data: res.items, totalCount: res.metadata.totalItems };
                },
                byKey: async (key: string) => ({ id: key, label: key }),
            }),
        [token, currentCompany?.id]
    );

    const dataSource = useMemo(
        () =>
            new CustomStore({
                key: "id",
                load: async (loadOptions: any) => {
                    if (!token || !currentCompany?.id) return { data: [], totalCount: 0 };
                    void refreshVersion;
                    try {
                        const res = await withholdingsService.getExclusions(
                            {
                                authorityId,
                                taxId: taxIdFilter.trim() || undefined,
                                includeInactive,
                                asOf: toIsoDate(asOf) || undefined,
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
                            mapError(error, "No se pudieron cargar las exclusiones"),
                            "error",
                            3500
                        );
                        return { data: [], totalCount: 0 };
                    }
                },
            }),
        [
            token,
            currentCompany?.id,
            authorityId,
            taxIdFilter,
            includeInactive,
            asOf,
            refreshVersion,
        ]
    );

    const resetForm = () => {
        setFormAuthorityId(authorityId || "");
        setFormTaxId("");
        setFormTaxIdRaw("");
        setFormRate(null);
        setFormAmountType("percent");
        setFormValidFrom(new Date());
        setFormValidTo(null);
        setFormCertificateNumber("");
        setFormSupplierId(null);
        setFormNote("");
        setFormActive(true);
    };

    const openCreate = () => {
        setEditing(null);
        resetForm();
        setModalOpen(true);
    };

    const openEdit = async (row: IFWithholdingExclusion) => {
        if (!token || !currentCompany?.id) return;
        try {
            const detail = await withholdingsService.getExclusionById(
                row.id,
                token,
                currentCompany.id
            );
            setEditing(detail);
            setFormAuthorityId(detail.authorityId);
            setFormTaxId(detail.taxId);
            setFormTaxIdRaw(detail.taxIdRaw || "");
            setFormRate(detail.rate != null && detail.rate !== "" ? Number(detail.rate) : null);
            setFormAmountType(detail.amountType || "percent");
            setFormValidFrom(detail.validFrom ? new Date(detail.validFrom) : null);
            setFormValidTo(detail.validTo ? new Date(detail.validTo) : null);
            setFormCertificateNumber(detail.certificateNumber || "");
            setFormSupplierId(detail.supplierId);
            setFormNote(detail.note || "");
            setFormActive(detail.active);
            setModalOpen(true);
        } catch (error) {
            notify(mapError(error, "No se pudo cargar la exclusión"), "error", 3500);
        }
    };

    const handleSave = async () => {
        if (!token || !currentCompany?.id || !canModify) return;

        if (editing) {
            setSaving(true);
            try {
                const payload: IFWithholdingExclusionUpdate = {
                    rate: formRate,
                    amountType: formAmountType,
                    validTo: toIsoDate(formValidTo),
                    certificateNumber: formCertificateNumber.trim() || null,
                    note: formNote.trim() || null,
                    active: formActive,
                };
                await withholdingsService.updateExclusion(
                    editing.id,
                    payload,
                    token,
                    currentCompany.id
                );
                notify("Exclusión actualizada", "success", 2500);
                setModalOpen(false);
                bump();
            } catch (error) {
                notify(mapError(error, "No se pudo actualizar"), "error", 4000);
            } finally {
                setSaving(false);
            }
            return;
        }

        if (!formAuthorityId || !formTaxId.trim() || !formValidFrom) {
            notify("Autoridad, CUIT y vigencia desde son obligatorios", "warning", 3000);
            return;
        }

        setSaving(true);
        try {
            const payload: IFWithholdingExclusionCreate = {
                companyId: currentCompany.id,
                authorityId: formAuthorityId,
                taxId: formTaxId.trim(),
                taxIdRaw: formTaxIdRaw.trim() || null,
                validFrom: toIsoDate(formValidFrom)!,
                validTo: toIsoDate(formValidTo),
                rate: formRate,
                amountType: formAmountType,
                certificateNumber: formCertificateNumber.trim() || null,
                supplierId: formSupplierId,
                note: formNote.trim() || null,
            };
            await withholdingsService.createExclusion(payload, token);
            notify("Exclusión creada", "success", 2500);
            setModalOpen(false);
            bump();
        } catch (error) {
            notify(mapError(error, "No se pudo crear la exclusión"), "error", 4000);
        } finally {
            setSaving(false);
        }
    };

    const columns: IGenericDataGridColumn[] = useMemo(
        () => [
            {
                dataField: "authorityCode",
                caption: "Autoridad",
                width: 110,
                calculateCellValue: (row: IFWithholdingExclusion) =>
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
                calculateCellValue: (row: IFWithholdingExclusion) =>
                    amountTypeLabel(row.amountType),
            },
            { dataField: "validFrom", caption: "Desde", width: 110, dataType: "date" },
            { dataField: "validTo", caption: "Hasta", width: 110, dataType: "date" },
            { dataField: "certificateNumber", caption: "Certificado", width: 130 },
            {
                dataField: "active",
                caption: "Activo",
                width: 80,
                dataType: "boolean",
            },
            { dataField: "note", caption: "Nota" },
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
                <div className="flex flex-col gap-1 min-w-[140px]">
                    <label className="text-xs text-main/60">Incluir inactivas</label>
                    <SelectBox
                        dataSource={[
                            { id: true, name: "Sí" },
                            { id: false, name: "No" },
                        ]}
                        valueExpr="id"
                        displayExpr="name"
                        value={includeInactive}
                        onValueChanged={(e) => {
                            if (!e.event) return;
                            setIncludeInactive(Boolean(e.value));
                            bump();
                        }}
                        stylingMode="filled"
                        dropDownOptions={{
                            wrapperAttr: { class: "popup-menu-container" },
                        }}
                    />
                </div>
                <Button
                    text="Buscar"
                    stylingMode="outlined"
                    onClick={() => bump()}
                />
            </div>

            <div className="flex-1 min-h-0">
                <GenericDataGrid
                    ref={gridRef}
                    gridId="withholding-exclusions-grid"
                    keyExpr="id"
                    dataSource={dataSource}
                    remoteOperations={true}
                    columns={columns}
                    export={{ enabled: true, fileName: "ExclusionesRetencion" }}
                    editing={{
                        allowAdding: canModify,
                        allowUpdating: false,
                        allowDeleting: false,
                        useIcons: true,
                        onAdd: openCreate,
                    }}
                    actions={
                        canModify
                            ? [
                                  {
                                      icon: "edit",
                                      hint: "Editar",
                                      onClick: (row: IFWithholdingExclusion) =>
                                          void openEdit(row),
                                  },
                              ]
                            : []
                    }
                />
            </div>

            <Popup
                visible={modalOpen}
                onHiding={() => setModalOpen(false)}
                dragEnabled={false}
                showCloseButton={!saving}
                showTitle
                title={editing ? "Editar exclusión" : "Nueva exclusión"}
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
                            disabled={saving || Boolean(editing) || !authorities.length}
                            dropDownOptions={{
                                wrapperAttr: { class: "popup-menu-container" },
                            }}
                        />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        <div className="flex flex-col gap-1">
                            <label className="text-xs text-main/60">CUIT / tax id *</label>
                            <TextBox
                                value={formTaxId}
                                onValueChanged={(e) =>
                                    setFormTaxId(String(e.value ?? ""))
                                }
                                stylingMode="filled"
                                disabled={saving || Boolean(editing)}
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <label className="text-xs text-main/60">tax id raw</label>
                            <TextBox
                                value={formTaxIdRaw}
                                onValueChanged={(e) =>
                                    setFormTaxIdRaw(String(e.value ?? ""))
                                }
                                stylingMode="filled"
                                disabled={saving || Boolean(editing)}
                            />
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        <div className="flex flex-col gap-1">
                            <label className="text-xs text-main/60">Tasa</label>
                            <NumberBox
                                value={formRate ?? undefined}
                                onValueChanged={(e) =>
                                    setFormRate(
                                        e.value == null || e.value === ""
                                            ? null
                                            : Number(e.value)
                                    )
                                }
                                stylingMode="filled"
                                disabled={saving}
                                min={0}
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <label className="text-xs text-main/60">Tipo monto</label>
                            <SelectBox
                                dataSource={AMOUNT_TYPE_OPTIONS}
                                valueExpr="id"
                                displayExpr="name"
                                value={formAmountType}
                                onValueChanged={(e) => {
                                    if (!e.event) return;
                                    setFormAmountType(String(e.value || "percent"));
                                }}
                                stylingMode="filled"
                                disabled={saving}
                                dropDownOptions={{
                                    wrapperAttr: { class: "popup-menu-container" },
                                }}
                            />
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        <div className="flex flex-col gap-1">
                            <label className="text-xs text-main/60">Vigente desde *</label>
                            <DateBox
                                value={formValidFrom ?? undefined}
                                onValueChanged={(e) =>
                                    setFormValidFrom(
                                        e.value ? new Date(e.value as Date) : null
                                    )
                                }
                                type="date"
                                displayFormat="dd/MM/yyyy"
                                stylingMode="filled"
                                disabled={saving || Boolean(editing)}
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <label className="text-xs text-main/60">Vigente hasta</label>
                            <DateBox
                                value={formValidTo ?? undefined}
                                onValueChanged={(e) =>
                                    setFormValidTo(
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
                    </div>
                    <div className="flex flex-col gap-1">
                        <label className="text-xs text-main/60">Nº certificado</label>
                        <TextBox
                            value={formCertificateNumber}
                            onValueChanged={(e) =>
                                setFormCertificateNumber(String(e.value ?? ""))
                            }
                            stylingMode="filled"
                            disabled={saving}
                        />
                    </div>
                    <div className="flex flex-col gap-1">
                        <label className="text-xs text-main/60">Proveedor</label>
                        <SelectBox
                            dataSource={suppliersStore}
                            valueExpr="id"
                            displayExpr="label"
                            value={formSupplierId}
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setFormSupplierId(e.value ? String(e.value) : null);
                            }}
                            searchEnabled
                            showClearButton
                            stylingMode="filled"
                            disabled={saving || Boolean(editing)}
                            dropDownOptions={{
                                wrapperAttr: { class: "popup-menu-container" },
                            }}
                        />
                    </div>
                    <div className="flex flex-col gap-1">
                        <label className="text-xs text-main/60">Nota</label>
                        <TextBox
                            value={formNote}
                            onValueChanged={(e) => setFormNote(String(e.value ?? ""))}
                            stylingMode="filled"
                            disabled={saving}
                        />
                    </div>
                    {editing && (
                        <CheckBox
                            text="Activo"
                            value={formActive}
                            onValueChanged={(e) => setFormActive(Boolean(e.value))}
                            disabled={saving}
                        />
                    )}
                </div>
                <ToolbarItem
                    widget="dxButton"
                    toolbar="bottom"
                    location="after"
                    options={{
                        text: "Cancelar",
                        onClick: () => setModalOpen(false),
                        disabled: saving,
                    }}
                />
                <ToolbarItem toolbar="bottom" location="after">
                    <Button
                        text={saving ? "Guardando…" : "Guardar"}
                        type="default"
                        stylingMode="contained"
                        disabled={saving}
                        onClick={() => void handleSave()}
                        className="!bg-focus-300 !text-variant !rounded-dx"
                    />
                </ToolbarItem>
            </Popup>
        </div>
    );
}
