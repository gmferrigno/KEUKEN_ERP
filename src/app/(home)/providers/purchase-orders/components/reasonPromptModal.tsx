"use client";

import { useEffect, useState } from "react";
import { Popup } from "devextreme-react/popup";
import { TextArea } from "devextreme-react/text-area";
import { Button } from "@repo/devextreme";

interface Props {
    isOpen: boolean;
    title: string;
    description?: string;
    placeholder?: string;
    confirmText?: string;
    saving?: boolean;
    onClose: () => void;
    onConfirm: (reason: string) => void;
}

export default function ReasonPromptModal({
    isOpen,
    title,
    description,
    placeholder = "Motivo (obligatorio)",
    confirmText = "Confirmar",
    saving = false,
    onClose,
    onConfirm,
}: Props) {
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
            title={title}
            width={460}
            height="auto"
            className="custom-popup"
        >
            <div className="flex flex-col gap-3 p-1">
                {description && <p className="text-sm text-main/80">{description}</p>}
                <TextArea
                    value={reason}
                    onValueChanged={(e) => setReason(String(e.value ?? ""))}
                    placeholder={placeholder}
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
                        text={saving ? "Procesando…" : confirmText}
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
