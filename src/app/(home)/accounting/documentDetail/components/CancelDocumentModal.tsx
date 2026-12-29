"use client";

import { useEffect, useState } from "react";
import { Popup } from "devextreme-react/popup";
import { TextArea } from "devextreme-react/text-area";
import { Button } from "@repo/devextreme";

interface CancelDocumentModalProps {
    isOpen: boolean;
    documentLabel: string;
    isSale: boolean;
    isPaid: boolean;
    saving: boolean;
    onClose: () => void;
    onConfirm: (reason: string | undefined) => void;
}

export default function CancelDocumentModal({
    isOpen,
    documentLabel,
    isSale,
    isPaid,
    saving,
    onClose,
    onConfirm,
}: CancelDocumentModalProps) {
    const [reason, setReason] = useState("");

    useEffect(() => {
        if (!isOpen) return;
        setReason("");
    }, [isOpen]);

    const canSubmit = (!isPaid || reason.trim().length >= 3) && !saving;

    return (
        <Popup
            visible={isOpen}
            onHiding={onClose}
            dragEnabled={false}
            showCloseButton={!saving}
            title="Anular comprobante"
            width={460}
            height="auto"
        >
            <div className="flex flex-col gap-3 p-1">
                <p className="text-sm text-main/80">
                    Vas a anular <span className="font-semibold">{documentLabel}</span>.
                </p>
                {isSale && (
                    <div
                        role="status"
                        className="rounded-dx border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-main"
                    >
                        En comprobantes de venta la anulación <strong>no revierte</strong> el
                        asiento contable.
                    </div>
                )}
                {isPaid && (
                    <p className="text-xs text-main/60">
                        El comprobante está pagado: el motivo es obligatorio.
                    </p>
                )}
                <TextArea
                    value={reason}
                    onValueChanged={(e) => setReason(String(e.value ?? ""))}
                    placeholder={
                        isPaid
                            ? "Motivo de anulación (obligatorio)"
                            : "Motivo de anulación (opcional)"
                    }
                    height={100}
                    stylingMode="filled"
                />
                <div className="flex justify-end gap-2 pt-1">
                    <Button
                        text="Volver"
                        stylingMode="outlined"
                        onClick={onClose}
                        disabled={saving}
                    />
                    <Button
                        text={saving ? "Anulando..." : "Anular"}
                        type="danger"
                        stylingMode="contained"
                        disabled={!canSubmit}
                        onClick={() =>
                            onConfirm(reason.trim() ? reason.trim() : undefined)
                        }
                    />
                </div>
            </div>
        </Popup>
    );
}
