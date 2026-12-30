"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Popup, Position, ToolbarItem } from "devextreme-react/popup";
import { TextBox } from "devextreme-react/text-box";
import { CheckBox } from "devextreme-react/check-box";
import { Button, SelectBox, GenericDataGrid, IGenericDataGridColumn } from "@repo/devextreme";
import notify from "devextreme/ui/notify";
import { useAuth } from "@/contexts/AuthContext";
import { ApiError } from "@repo/erp-api-client";
import {
    IFAccount,
    IFAccountingPaymentMethod,
    IFAccountingPaymentMethodCreate,
    IFAccountingPaymentMethodUpdate,
} from "@repo/api-contracts/erp";
import { accountingPaymentMethodsService } from "@repo/erp-services/accountant/accountingPaymentMethods.service";
import { accountsService } from "@repo/erp-services/accountant/accounts.service";

interface Props {
    canModify: boolean;
}

const mapError = (error: unknown, fallback: string) => {
    if (error instanceof ApiError && error.message) return error.message;
    if (error instanceof Error && error.message) return error.message;
    return fallback;
};

/** ABM de medios de pago contables (requiere cuenta GL). */
export default function AccountingPaymentMethodsPanel({ canModify }: Props) {
    const { token, currentCompany } = useAuth();
    const [rows, setRows] = useState<IFAccountingPaymentMethod[]>([]);
    const [accounts, setAccounts] = useState<IFAccount[]>([]);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<IFAccountingPaymentMethod | null>(null);
    const [code, setCode] = useState("");
    const [name, setName] = useState("");
    const [glAccountId, setGlAccountId] = useState("");
    const [note, setNote] = useState("");
    const [active, setActive] = useState(true);

    const load = useCallback(async () => {
        if (!token || !currentCompany?.id) return;
        setLoading(true);
        try {
            const res = await accountingPaymentMethodsService.getAll(
                { activeOnly: false },
                token,
                currentCompany.id
            );
            setRows(res.items || []);
        } catch (error) {
            notify(mapError(error, "No se pudieron cargar los medios"), "error", 3500);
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
        accountsService
            .getAll(token, currentCompany.id, { limit: 500, chart_status: "active" })
            .then((res) => setAccounts(res.items || []))
            .catch(() => setAccounts([]));
    }, [token, currentCompany?.id]);

    const openCreate = () => {
        setEditing(null);
        setCode("");
        setName("");
        setGlAccountId("");
        setNote("");
        setActive(true);
        setModalOpen(true);
    };

    const openEdit = (row: IFAccountingPaymentMethod) => {
        setEditing(row);
        setCode(row.code);
        setName(row.name);
        setGlAccountId(row.glAccountId || "");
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
        if (!glAccountId) {
            notify("Asigná una cuenta contable (GL)", "warning", 2500);
            return;
        }
        setSaving(true);
        try {
            if (editing) {
                const payload: IFAccountingPaymentMethodUpdate = {
                    name: name.trim(),
                    glAccountId,
                    note: note.trim() || null,
                    active,
                };
                await accountingPaymentMethodsService.update(
                    editing.id,
                    payload,
                    token,
                    currentCompany.id
                );
                notify("Medio actualizado", "success", 2500);
            } else {
                const payload: IFAccountingPaymentMethodCreate = {
                    companyId: currentCompany.id,
                    code: code.trim(),
                    name: name.trim(),
                    glAccountId,
                    note: note.trim() || null,
                    active,
                };
                await accountingPaymentMethodsService.create(payload, token);
                notify("Medio creado", "success", 2500);
            }
            setModalOpen(false);
            await load();
        } catch (error) {
            notify(mapError(error, "No se pudo guardar el medio"), "error", 4000);
        } finally {
            setSaving(false);
        }
    };

    const accountLabel = (item: IFAccount) =>
        item ? `${item.code} · ${item.name}` : "";

    const columns: IGenericDataGridColumn[] = useMemo(
        () => [
            { dataField: "code", caption: "Código", width: 120 },
            { dataField: "name", caption: "Nombre" },
            {
                dataField: "glAccountId",
                caption: "Cuenta GL",
                calculateCellValue: (row: IFAccountingPaymentMethod) => {
                    const acc = accounts.find((a) => a.id === row.glAccountId);
                    return acc ? `${acc.code} · ${acc.name}` : row.glAccountId || "—";
                },
            },
            {
                dataField: "active",
                caption: "Activo",
                width: 90,
                dataType: "boolean",
            },
            { dataField: "note", caption: "Nota" },
        ],
        [accounts]
    );

    return (
        <div className="flex flex-col w-full h-full min-h-0 gap-2 p-1">
            <div className="flex-1 min-h-0">
                <GenericDataGrid
                    gridId="accounting-payment-methods-grid"
                    keyExpr="id"
                    dataSource={loading ? [] : rows}
                    columns={columns}
                    export={{ enabled: true, fileName: "MediosPagoContables" }}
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
                                      onClick: (data: IFAccountingPaymentMethod) =>
                                          openEdit(data),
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
                title={editing ? "Editar medio contable" : "Nuevo medio contable"}
                width={520}
                height="auto"
                className="custom-popup"
            >
                <Position at="center" my="center" />
                <div className="flex flex-col gap-2 p-2">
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
                    <div className="flex flex-col gap-1">
                        <label className="text-xs text-main/60">Cuenta GL *</label>
                        <SelectBox
                            dataSource={accounts}
                            valueExpr="id"
                            displayExpr={accountLabel}
                            searchExpr={["code", "name"]}
                            value={glAccountId || null}
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setGlAccountId(String(e.value || ""));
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
                    <CheckBox
                        text="Activo"
                        value={active}
                        onValueChanged={(e) => setActive(Boolean(e.value))}
                        disabled={saving}
                    />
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
