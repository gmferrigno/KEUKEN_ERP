"use client";

import { useEffect, useState } from "react";
import { Popup, Position, ToolbarItem } from "devextreme-react/popup";
import { DateBox } from "devextreme-react/date-box";
import { TextArea } from "devextreme-react/text-area";
import TagBox from "devextreme-react/tag-box";
import { Button } from "@repo/devextreme";
import notify from "devextreme/ui/notify";
import { useAuth } from "@/contexts/AuthContext";
import { IFTax } from "@repo/api-contracts/erp";
import { perceptionsService } from "@repo/erp-services/accountant/perceptions.service";
import { taxesService } from "@repo/erp-services/accountant/taxes.service";
import { ApiError } from "@repo/erp-api-client";

interface Props {
    isOpen: boolean;
    documentId: string;
    onClose: () => void;
    onSuccess: () => void;
}

const mapError = (error: unknown, fallback: string) => {
    if (error instanceof ApiError && error.message) return error.message;
    if (error instanceof Error && error.message) return error.message;
    return fallback;
};

const toIsoDate = (value: Date | null): string | null =>
    value ? value.toISOString().slice(0, 10) : null;

const summarize = (raw: unknown) => {
    if (raw == null) return null;
    try {
        return JSON.stringify(raw, null, 2);
    } catch {
        return String(raw);
    }
};

/** Recálculo de percepciones footer en draft/validated. */
export default function DocumentRecalculatePerceptionsModal({
    isOpen,
    documentId,
    onClose,
    onSuccess,
}: Props) {
    const { token, currentCompany } = useAuth();
    const [footerTaxes, setFooterTaxes] = useState<IFTax[]>([]);
    const [footerTaxIds, setFooterTaxIds] = useState<string[]>([]);
    const [asOf, setAsOf] = useState<Date | null>(null);
    const [saving, setSaving] = useState(false);
    const [resultText, setResultText] = useState<string | null>(null);

    useEffect(() => {
        if (!isOpen || !token || !currentCompany?.id) return;
        setFooterTaxIds([]);
        setAsOf(null);
        setResultText(null);
        taxesService
            .getAll(token, currentCompany.id)
            .then((res) =>
                setFooterTaxes(
                    (res.items || []).filter((t) => t.taxScope === "footer" && t.active)
                )
            )
            .catch(() => setFooterTaxes([]));
    }, [isOpen, token, currentCompany?.id]);

    const taxLabel = (item: IFTax) =>
        item ? `${item.name}${item.amountType ? ` (${item.amountType})` : ""}` : "";

    const handleSave = async () => {
        if (!token || !currentCompany?.id) return;
        if (!footerTaxIds.length) {
            notify("Seleccioná al menos un impuesto de pie", "warning", 2500);
            return;
        }
        setSaving(true);
        try {
            const result = await perceptionsService.recalculateDocument(
                documentId,
                {
                    footerTaxIds,
                    asOf: toIsoDate(asOf),
                },
                token,
                currentCompany.id
            );
            setResultText(summarize(result));
            notify("Percepciones recalculadas", "success", 3000);
            onSuccess();
        } catch (error) {
            notify(mapError(error, "No se pudieron recalcular las percepciones"), "error", 4000);
        } finally {
            setSaving(false);
        }
    };

    return (
        <Popup
            visible={isOpen}
            onHiding={onClose}
            dragEnabled={false}
            showCloseButton={!saving}
            showTitle
            title="Recalcular percepciones"
            width={520}
            height="auto"
            className="custom-popup"
        >
            <Position at="center" my="center" />
            <div className="flex flex-col gap-2 p-2">
                <p className="text-xs text-main/60 m-0">
                    Persiste agregados de percepción en el comprobante (draft/validated).
                </p>
                <div className="flex flex-col gap-1">
                    <label className="text-xs text-main/60">Impuestos de pie *</label>
                    <TagBox
                        dataSource={footerTaxes}
                        valueExpr="id"
                        displayExpr={taxLabel}
                        value={footerTaxIds}
                        onValueChanged={(e) => {
                            if (!e.event) return;
                            setFooterTaxIds(
                                Array.isArray(e.value)
                                    ? e.value.map((v: string) => String(v))
                                    : []
                            );
                        }}
                        searchEnabled
                        showSelectionControls
                        applyValueMode="useButtons"
                        stylingMode="filled"
                        disabled={saving || !footerTaxes.length}
                        dropDownOptions={{
                            wrapperAttr: { class: "popup-menu-container" },
                        }}
                    />
                </div>
                <div className="flex flex-col gap-1">
                    <label className="text-xs text-main/60">Vigencia (as of)</label>
                    <DateBox
                        value={asOf ?? undefined}
                        onValueChanged={(e) =>
                            setAsOf(e.value ? new Date(e.value as Date) : null)
                        }
                        type="date"
                        displayFormat="dd/MM/yyyy"
                        stylingMode="filled"
                        disabled={saving}
                        showClearButton
                    />
                </div>
                {resultText && (
                    <div className="flex flex-col gap-1">
                        <label className="text-xs text-main/60">Respuesta</label>
                        <TextArea
                            value={resultText}
                            readOnly
                            height={140}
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
                    onClick: onClose,
                    disabled: saving,
                }}
            />
            <ToolbarItem toolbar="bottom" location="after">
                <Button
                    text={saving ? "Recalculando…" : "Recalcular"}
                    type="default"
                    stylingMode="contained"
                    disabled={saving}
                    onClick={() => void handleSave()}
                    className="!bg-focus-300 !text-variant !rounded-dx"
                />
            </ToolbarItem>
        </Popup>
    );
}
