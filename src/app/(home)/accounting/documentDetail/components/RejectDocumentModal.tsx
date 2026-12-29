"use client";

import { useEffect, useState } from "react";
import { Popup } from "devextreme-react/popup";
import { TextArea } from "devextreme-react/text-area";
import { Button } from "@repo/devextreme";

interface RejectDocumentModalProps {
    isOpen: boolean;
    documentLabel: string;
    saving: boolean;
    onClose: () => void;
    onConfirm: (reason: string) => void;
}

export default function RejectDocumentModal({
    isOpen,
    documentLabel,
    saving,
    onClose,
    onConfirm,
}: RejectDocumentModalProps) {
    const [reason, setReason] = useState("");

    useEffect(() => {
        if (!isOpen) return;
        setReason("");
    }, [isOpen]);

    const canSubmit = reason.trim().length >= 3 && !saving;

    return (
        <Popup
            visible={isOpen}
            onHiding={onClose}
            dragEnabled={false}
            showCloseButton={!saving}
            title="Rechazar comprobante"
            width={440}
            height="auto"
        >
            <div className="flex flex-col gap-3 p-1">
                <p className="text-sm text-main/80">
                    Vas a rechazar <span className="font-semibold">{documentLabel}</span>. Solo
                    aplica a comprobantes en estado validado.
                </p>
                <TextArea
                    value={reason}
                    onValueChanged={(e) => setReason(String(e.value ?? ""))}
                    placeholder="Motivo del rechazo (mín. 3 caracteres)"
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
                        text={saving ? "Rechazando..." : "Rechazar"}
                        type="danger"
                        stylingMode="contained"
                        disabled={!canSubmit}
                        onClick={() => onConfirm(reason.trim())}
                    />
                </div>
            </div>
        </Popup>
    );
}
