"use client";

import { useEffect, useState } from "react";
import { Popup, Position, ToolbarItem } from "devextreme-react/popup";
import { NumberBox } from "devextreme-react/number-box";
import { TextBox } from "devextreme-react/text-box";
import { TextArea } from "devextreme-react/text-area";
import { DateBox } from "devextreme-react/date-box";
import notify from "devextreme/ui/notify";
import { Button, SelectBox } from "@repo/devextreme";
import { GenericSectionCard } from "@repo/custom-components";
import { IFBranch, IFCurrentAccountAdjustment } from "@repo/api-contracts/erp";
import { useAuth } from "@/contexts/AuthContext";
import { currentAccountsService } from "@repo/erp-services/accountant/currentAccounts.service";
import {
    mapError,
    toIsoDate,
} from "../lib/currentAccountFields";

interface Props {
    isOpen: boolean;
    ccId: string;
    branches: IFBranch[];
    defaultBranchId?: string | null;
    partnerType: "customer" | "supplier";
    partnerId?: string | null;
    onClose: () => void;
    onSuccess: () => void;
}

export default function CurrentAccountAdjustmentModal({
    isOpen,
    ccId,
    branches,
    defaultBranchId,
    partnerType,
    partnerId,
    onClose,
    onSuccess,
}: Props) {
    const { token, currentCompany } = useAuth();
    const [amount, setAmount] = useState<number | null>(null);
    const [description, setDescription] = useState("");
    const [branchId, setBranchId] = useState("");
    const [code, setCode] = useState("");
    const [opDate, setOpDate] = useState<Date | null>(null);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!isOpen) return;
        setAmount(null);
        setDescription("");
        setBranchId(defaultBranchId || "");
        setCode("");
        setOpDate(null);
    }, [isOpen, defaultBranchId]);

    const handleSave = async () => {
        if (!token || !currentCompany?.id) return;
        if (amount == null || !Number.isFinite(amount) || amount === 0) {
            notify("Indicá un monto distinto de cero", "warning", 2500);
            return;
        }
        if (!description.trim()) {
            notify("La descripción es obligatoria", "warning", 2500);
            return;
        }
        if (!branchId) {
            notify("La sucursal es obligatoria para el ajuste", "warning", 2500);
            return;
        }

        const payload: IFCurrentAccountAdjustment = {
            amount,
            description: description.trim(),
            branchId,
            code: code.trim() || null,
            opDate: toIsoDate(opDate),
            customerId: partnerType === "customer" ? partnerId || null : null,
            supplierId: partnerType === "supplier" ? partnerId || null : null,
        };

        setSaving(true);
        try {
            await currentAccountsService.createAdjustment(
                ccId,
                payload,
                token,
                currentCompany.id
            );
            notify("Ajuste registrado", "success", 2500);
            onSuccess();
            onClose();
        } catch (error) {
            notify(mapError(error, "No se pudo registrar el ajuste"), "error", 4000);
        } finally {
            setSaving(false);
        }
    };

    return (
        <Popup
            visible={isOpen}
            onHiding={onClose}
            dragEnabled
            showCloseButton
            showTitle
            title="Ajuste de cuenta corriente"
            width={520}
            height="auto"
            maxHeight="90vh"
        >
            <Position at="center" my="center" collision="fit" />
            <div className="flex flex-col gap-3 p-3">
                <GenericSectionCard
                    title="Datos del ajuste"
                    className="!border-variant/20"
                    bodyClassName="flex flex-col gap-2 !border-variant/20"
                >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div className="flex flex-col gap-1">
                            <label className="text-xs text-main/60">Monto *</label>
                            <NumberBox
                                value={amount ?? undefined}
                                stylingMode="filled"
                                disabled={saving}
                                onValueChanged={(e) => {
                                    if (!e.event) return;
                                    setAmount(
                                        e.value != null && Number.isFinite(Number(e.value))
                                            ? Number(e.value)
                                            : null
                                    );
                                }}
                                width="100%"
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <label className="text-xs text-main/60">Sucursal *</label>
                            <SelectBox
                                dataSource={branches}
                                valueExpr="id"
                                displayExpr={(b: IFBranch) =>
                                    b ? `${b.code} · ${b.name}` : ""
                                }
                                value={branchId || null}
                                searchEnabled
                                stylingMode="filled"
                                disabled={saving || !branches.length}
                                onValueChanged={(e) => {
                                    if (!e.event) return;
                                    setBranchId(e.value ? String(e.value) : "");
                                }}
                                width="100%"
                            />
                        </div>
                        <div className="flex flex-col gap-1 sm:col-span-2">
                            <label className="text-xs text-main/60">Descripción *</label>
                            <TextArea
                                value={description}
                                stylingMode="filled"
                                height={72}
                                disabled={saving}
                                onValueChanged={(e) => {
                                    if (!e.event) return;
                                    setDescription(String(e.value ?? ""));
                                }}
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <label className="text-xs text-main/60">Código</label>
                            <TextBox
                                value={code}
                                stylingMode="filled"
                                disabled={saving}
                                onValueChanged={(e) => {
                                    if (!e.event) return;
                                    setCode(String(e.value ?? ""));
                                }}
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <label className="text-xs text-main/60">Fecha op.</label>
                            <DateBox
                                value={opDate ?? undefined}
                                stylingMode="filled"
                                type="date"
                                displayFormat="dd/MM/yyyy"
                                disabled={saving}
                                showClearButton
                                onValueChanged={(e) => {
                                    if (!e.event) return;
                                    setOpDate(e.value ? (e.value as Date) : null);
                                }}
                            />
                        </div>
                    </div>
                </GenericSectionCard>
            </div>
            <ToolbarItem toolbar="bottom" location="after">
                <Button
                    text="Cerrar"
                    stylingMode="outlined"
                    disabled={saving}
                    onClick={onClose}
                />
            </ToolbarItem>
            <ToolbarItem toolbar="bottom" location="after">
                <Button
                    text={saving ? "Guardando…" : "Registrar"}
                    type="default"
                    stylingMode="contained"
                    disabled={saving}
                    onClick={() => void handleSave()}
                    className="!bg-focus-300 !text-variant"
                />
            </ToolbarItem>
        </Popup>
    );
}
