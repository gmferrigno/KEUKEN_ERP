"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Popup, Position, ToolbarItem } from "devextreme-react/popup";
import { TextBox } from "devextreme-react/text-box";
import { NumberBox } from "devextreme-react/number-box";
import { CheckBox } from "devextreme-react/check-box";
import { Button, SelectBox, GenericDataGrid, IGenericDataGridColumn } from "@repo/devextreme";
import notify from "devextreme/ui/notify";
import { useAuth } from "@/contexts/AuthContext";
import {
    IFAccount,
    IFTaxAuthority,
    IFJurisdiction,
    IFWithholdingTax,
    IFWithholdingTaxCreate,
    IFWithholdingTaxType,
    IFWithholdingTaxUpdate,
} from "@repo/api-contracts/erp";
import { withholdingsService } from "@repo/erp-services/accountant/withholdings.service";
import { accountsService } from "@repo/erp-services/accountant/accounts.service";
import { localizationService } from "@repo/erp-services/localization.service";
import {
    AMOUNT_TYPE_OPTIONS,
    BASE_KIND_OPTIONS,
    RATE_SOURCE_OPTIONS,
    amountTypeLabel,
    mapError,
    rateSourceLabel,
} from "../lib/withholdingFields";

interface Props {
    canModify: boolean;
}

/** ABM de reglas de retención (withholding-taxes). */
export default function WithholdingTaxesPanel({ canModify }: Props) {
    const { token, currentCompany } = useAuth();
    const [rows, setRows] = useState<IFWithholdingTax[]>([]);
    const [taxTypes, setTaxTypes] = useState<IFWithholdingTaxType[]>([]);
    const [authorities, setAuthorities] = useState<IFTaxAuthority[]>([]);
    const [jurisdictions, setJurisdictions] = useState<IFJurisdiction[]>([]);
    const [accounts, setAccounts] = useState<IFAccount[]>([]);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<IFWithholdingTax | null>(null);

    const [code, setCode] = useState("");
    const [name, setName] = useState("");
    const [taxTypeId, setTaxTypeId] = useState("");
    const [authorityId, setAuthorityId] = useState("");
    const [jurisdictionId, setJurisdictionId] = useState("");
    const [rateSource, setRateSource] = useState("manual");
    const [amountType, setAmountType] = useState("percent");
    const [amount, setAmount] = useState<number | null>(null);
    const [baseKind, setBaseKind] = useState("manual");
    const [glLiabilityAccountId, setGlLiabilityAccountId] = useState("");
    const [note, setNote] = useState("");
    const [active, setActive] = useState(true);

    const countryCode =
        (currentCompany as { countryCode?: string; country_code?: string } | null)
            ?.countryCode ||
        (currentCompany as { countryCode?: string; country_code?: string } | null)
            ?.country_code ||
        "AR";

    const load = useCallback(async () => {
        if (!token || !currentCompany?.id) return;
        setLoading(true);
        try {
            const res = await withholdingsService.getTaxes(
                { includeInactive: true },
                token,
                currentCompany.id
            );
            setRows(res.items || []);
        } catch (error) {
            notify(mapError(error, "No se pudieron cargar las reglas"), "error", 3500);
            setRows([]);
        } finally {
            setLoading(false);
        }
    }, [token, currentCompany?.id]);

    useEffect(() => {
        void load();
    }, [load]);

    useEffect(() => {
        if (!token || !currentCompany?.id) return;
        void Promise.all([
            withholdingsService.getTaxTypes(token, currentCompany.id).catch(() => []),
            localizationService
                .getTaxAuthorities({ countryCode }, token, currentCompany.id)
                .catch(() => []),
            localizationService
                .getJurisdictions({ countryCode }, token, currentCompany.id)
                .catch(() => []),
            accountsService
                .getAll(token, currentCompany.id, { limit: 500, chart_status: "active" })
                .then((res) => res.items || [])
                .catch(() => []),
        ]).then(([types, auths, juris, accs]) => {
            setTaxTypes(types);
            setAuthorities(auths);
            setJurisdictions(juris);
            setAccounts(accs);
        });
    }, [token, currentCompany?.id, countryCode]);

    const resetForm = () => {
        setCode("");
        setName("");
        setTaxTypeId("");
        setAuthorityId("");
        setJurisdictionId("");
        setRateSource("manual");
        setAmountType("percent");
        setAmount(null);
        setBaseKind("manual");
        setGlLiabilityAccountId("");
        setNote("");
        setActive(true);
    };

    const openCreate = () => {
        setEditing(null);
        resetForm();
        setModalOpen(true);
    };

    const openEdit = (row: IFWithholdingTax) => {
        setEditing(row);
        setCode(row.code);
        setName(row.name);
        setTaxTypeId(row.taxTypeId);
        setAuthorityId(row.authorityId);
        setJurisdictionId(row.jurisdictionId || "");
        setRateSource(row.rateSource || "manual");
        setAmountType(row.amountType || "percent");
        setAmount(row.amount != null && row.amount !== "" ? Number(row.amount) : null);
        setBaseKind(row.baseKind || "manual");
        setGlLiabilityAccountId(row.glLiabilityAccountId || "");
        setNote(row.note || "");
        setActive(row.active);
        setModalOpen(true);
    };

    const handleSave = async () => {
        if (!token || !currentCompany?.id || !canModify) return;
        if (!code.trim() || !name.trim()) {
            notify("Código y nombre son obligatorios", "warning", 2500);
            return;
        }
        if (!editing && (!taxTypeId || !authorityId)) {
            notify("Tipo de retención y autoridad son obligatorios", "warning", 2500);
            return;
        }
        if (!glLiabilityAccountId) {
            notify("Asigná la cuenta de pasivo (GL)", "warning", 2500);
            return;
        }

        setSaving(true);
        try {
            if (editing) {
                const payload: IFWithholdingTaxUpdate = {
                    name: name.trim(),
                    note: note.trim() || null,
                    rateSource,
                    amountType,
                    amount,
                    baseKind,
                    glLiabilityAccountId,
                    active,
                };
                await withholdingsService.updateTax(
                    editing.id,
                    payload,
                    token,
                    currentCompany.id
                );
                notify("Regla actualizada", "success", 2500);
            } else {
                const payload: IFWithholdingTaxCreate = {
                    companyId: currentCompany.id,
                    code: code.trim(),
                    name: name.trim(),
                    taxTypeId,
                    authorityId,
                    jurisdictionId: jurisdictionId || null,
                    rateSource,
                    amountType,
                    amount: amount ?? undefined,
                    baseKind,
                    glLiabilityAccountId,
                    note: note.trim() || null,
                };
                await withholdingsService.createTax(payload, token);
                notify("Regla creada", "success", 2500);
            }
            setModalOpen(false);
            await load();
        } catch (error) {
            notify(mapError(error, "No se pudo guardar la regla"), "error", 4000);
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (row: IFWithholdingTax) => {
        if (!token || !currentCompany?.id || !canModify) return;
        if (row.active) {
            notify(
                "Desactivá la regla antes de eliminarla (preferible dejarla inactiva)",
                "warning",
                3500
            );
            return;
        }
        try {
            await withholdingsService.deleteTax(row.id, token, currentCompany.id);
            notify("Regla eliminada", "success", 2500);
            await load();
        } catch (error) {
            notify(mapError(error, "No se pudo eliminar la regla"), "error", 4000);
        }
    };

    const accountLabel = (item: IFAccount) =>
        item ? `${item.code} · ${item.name}` : "";
    const authorityLabel = (item: IFTaxAuthority) =>
        item ? `${item.code} · ${item.name}` : "";
    const jurisdictionLabel = (item: IFJurisdiction) =>
        item ? `${item.code} · ${item.name}` : "";
    const taxTypeLabel = (item: IFWithholdingTaxType) =>
        item ? `${item.code} · ${item.name}` : "";

    const columns: IGenericDataGridColumn[] = useMemo(
        () => [
            { dataField: "code", caption: "Código", width: 110 },
            { dataField: "name", caption: "Nombre" },
            {
                dataField: "taxTypeCode",
                caption: "Tipo",
                width: 110,
                calculateCellValue: (row: IFWithholdingTax) =>
                    row.taxTypeCode ||
                    taxTypes.find((t) => t.id === row.taxTypeId)?.code ||
                    "—",
            },
            {
                dataField: "authorityCode",
                caption: "Autoridad",
                width: 120,
                calculateCellValue: (row: IFWithholdingTax) =>
                    row.authorityCode ||
                    authorities.find((a) => a.id === row.authorityId)?.code ||
                    "—",
            },
            {
                dataField: "rateSource",
                caption: "Fuente tasa",
                width: 110,
                calculateCellValue: (row: IFWithholdingTax) =>
                    rateSourceLabel(row.rateSource),
            },
            {
                dataField: "amountType",
                caption: "Tipo monto",
                width: 110,
                calculateCellValue: (row: IFWithholdingTax) =>
                    amountTypeLabel(row.amountType),
            },
            {
                dataField: "amount",
                caption: "Monto/Tasa",
                width: 100,
                dataType: "number",
            },
            {
                dataField: "glLiabilityAccountId",
                caption: "Cuenta pasivo",
                calculateCellValue: (row: IFWithholdingTax) => {
                    const acc = accounts.find((a) => a.id === row.glLiabilityAccountId);
                    return acc
                        ? `${acc.code} · ${acc.name}`
                        : row.glLiabilityAccountId || "—";
                },
            },
            {
                dataField: "active",
                caption: "Activo",
                width: 80,
                dataType: "boolean",
            },
        ],
        [accounts, authorities, taxTypes]
    );

    return (
        <div className="flex flex-col w-full h-full min-h-0 gap-2 p-1">
            <div className="flex-1 min-h-0">
                <GenericDataGrid
                    gridId="withholding-taxes-grid"
                    keyExpr="id"
                    dataSource={loading ? [] : rows}
                    columns={columns}
                    export={{ enabled: true, fileName: "ReglasRetencion" }}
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
                                      onClick: (data: IFWithholdingTax) => openEdit(data),
                                  },
                                  {
                                      icon: "trash",
                                      hint: "Eliminar (solo inactiva)",
                                      visible: (data: IFWithholdingTax) => !data.active,
                                      onClick: (data: IFWithholdingTax) =>
                                          void handleDelete(data),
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
                title={editing ? "Editar regla de retención" : "Nueva regla de retención"}
                width={560}
                height="auto"
                className="custom-popup"
            >
                <Position at="center" my="center" />
                <div className="flex flex-col gap-2 p-2 max-h-[70vh] overflow-y-auto">
                    <div className="grid grid-cols-2 gap-2">
                        <div className="flex flex-col gap-1">
                            <label className="text-xs text-main/60">Código *</label>
                            <TextBox
                                value={code}
                                onValueChanged={(e) => setCode(String(e.value ?? ""))}
                                stylingMode="filled"
                                disabled={saving || Boolean(editing)}
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <label className="text-xs text-main/60">Nombre *</label>
                            <TextBox
                                value={name}
                                onValueChanged={(e) => setName(String(e.value ?? ""))}
                                stylingMode="filled"
                                disabled={saving}
                            />
                        </div>
                    </div>

                    <div className="flex flex-col gap-1">
                        <label className="text-xs text-main/60">Tipo de retención *</label>
                        <SelectBox
                            dataSource={taxTypes}
                            valueExpr="id"
                            displayExpr={taxTypeLabel}
                            searchExpr={["code", "name"]}
                            value={taxTypeId || null}
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setTaxTypeId(String(e.value || ""));
                            }}
                            searchEnabled
                            stylingMode="filled"
                            disabled={saving || Boolean(editing) || !taxTypes.length}
                            dropDownOptions={{
                                wrapperAttr: { class: "popup-menu-container" },
                            }}
                        />
                    </div>

                    <div className="flex flex-col gap-1">
                        <label className="text-xs text-main/60">Autoridad *</label>
                        <SelectBox
                            dataSource={authorities}
                            valueExpr="id"
                            displayExpr={authorityLabel}
                            searchExpr={["code", "name"]}
                            value={authorityId || null}
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                const next = String(e.value || "");
                                setAuthorityId(next);
                                const auth = authorities.find((a) => a.id === next);
                                if (auth?.jurisdictionId && !jurisdictionId) {
                                    setJurisdictionId(auth.jurisdictionId);
                                }
                            }}
                            searchEnabled
                            stylingMode="filled"
                            disabled={saving || Boolean(editing) || !authorities.length}
                            dropDownOptions={{
                                wrapperAttr: { class: "popup-menu-container" },
                            }}
                        />
                    </div>

                    <div className="flex flex-col gap-1">
                        <label className="text-xs text-main/60">Jurisdicción</label>
                        <SelectBox
                            dataSource={jurisdictions}
                            valueExpr="id"
                            displayExpr={jurisdictionLabel}
                            searchExpr={["code", "name"]}
                            value={jurisdictionId || null}
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setJurisdictionId(String(e.value || ""));
                            }}
                            searchEnabled
                            showClearButton
                            stylingMode="filled"
                            disabled={saving || Boolean(editing) || !jurisdictions.length}
                            dropDownOptions={{
                                wrapperAttr: { class: "popup-menu-container" },
                            }}
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                        <div className="flex flex-col gap-1">
                            <label className="text-xs text-main/60">Fuente de tasa</label>
                            <SelectBox
                                dataSource={RATE_SOURCE_OPTIONS}
                                valueExpr="id"
                                displayExpr="name"
                                value={rateSource}
                                onValueChanged={(e) => {
                                    if (!e.event) return;
                                    setRateSource(String(e.value || "manual"));
                                }}
                                stylingMode="filled"
                                disabled={saving}
                                dropDownOptions={{
                                    wrapperAttr: { class: "popup-menu-container" },
                                }}
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <label className="text-xs text-main/60">Tipo de monto</label>
                            <SelectBox
                                dataSource={AMOUNT_TYPE_OPTIONS}
                                valueExpr="id"
                                displayExpr="name"
                                value={amountType}
                                onValueChanged={(e) => {
                                    if (!e.event) return;
                                    setAmountType(String(e.value || "percent"));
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
                            <label className="text-xs text-main/60">Monto / tasa</label>
                            <NumberBox
                                value={amount ?? undefined}
                                onValueChanged={(e) =>
                                    setAmount(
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
                            <label className="text-xs text-main/60">Base</label>
                            <SelectBox
                                dataSource={BASE_KIND_OPTIONS}
                                valueExpr="id"
                                displayExpr="name"
                                value={baseKind}
                                onValueChanged={(e) => {
                                    if (!e.event) return;
                                    setBaseKind(String(e.value || "manual"));
                                }}
                                stylingMode="filled"
                                disabled={saving}
                                dropDownOptions={{
                                    wrapperAttr: { class: "popup-menu-container" },
                                }}
                            />
                        </div>
                    </div>

                    <div className="flex flex-col gap-1">
                        <label className="text-xs text-main/60">Cuenta pasivo (GL) *</label>
                        <SelectBox
                            dataSource={accounts}
                            valueExpr="id"
                            displayExpr={accountLabel}
                            searchExpr={["code", "name"]}
                            value={glLiabilityAccountId || null}
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setGlLiabilityAccountId(String(e.value || ""));
                            }}
                            searchEnabled
                            stylingMode="filled"
                            disabled={saving || !accounts.length}
                            dropDownOptions={{
                                wrapperAttr: { class: "popup-menu-container" },
                            }}
                        />
                    </div>

                    <div className="flex flex-col gap-1">
                        <label className="text-xs text-main/60">Nota</label>
                        <TextBox
                            value={note}
                            onValueChanged={(e) => setNote(String(e.value ?? ""))}
                            stylingMode="filled"
                            disabled={saving}
                        />
                    </div>

                    {editing && (
                        <CheckBox
                            text="Activo"
                            value={active}
                            onValueChanged={(e) => setActive(Boolean(e.value))}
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
