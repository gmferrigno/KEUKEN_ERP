"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { HeaderSelectBox, type GenericSelectBoxRef } from "@repo/devextreme";

export type DocumentSearchOption = {
    id: string;
    label: string;
};

function navigateDocumentDetail(
    router: ReturnType<typeof useRouter>,
    documentId: string | null
) {
    const url = documentId
        ? `/accounting/documentDetail?${new URLSearchParams({ id: documentId })}`
        : "/accounting/documentDetail";
    router.push(url);
}

interface DocumentDetailSearchProps {
    value: string | null;
    documents: DocumentSearchOption[];
    selectedLabel?: string | null;
    disabled?: boolean;
}

/** Selector de cabecera con la misma UX de clear/lock/loader que productDetail / saleOrderDetail. */
export default function DocumentDetailSearch({
    value,
    documents,
    selectedLabel,
    disabled = false,
}: DocumentDetailSearchProps) {
    const router = useRouter();
    const [selectedValue, setSelectedValue] = useState<string | null>(value);
    const [pinnedLabel, setPinnedLabel] = useState<string | null>(selectedLabel ?? null);
    const selectBoxRef = useRef<GenericSelectBoxRef>(null);

    useEffect(() => {
        const next = value || null;
        setSelectedValue(next);
        if (!next) {
            setPinnedLabel(null);
            selectBoxRef.current?.reset?.();
            selectBoxRef.current?.option?.("value", null);
            selectBoxRef.current?.option?.("text", "");
        }
    }, [value]);

    useEffect(() => {
        if (selectedLabel) setPinnedLabel(selectedLabel);
    }, [selectedLabel]);

    const effectiveLabel =
        selectedLabel ||
        pinnedLabel ||
        documents.find((d) => d.id === selectedValue)?.label ||
        null;

    // Sin label aún (entrada por URL): no bindear el id al SelectBox.
    const selectValue = effectiveLabel ? selectedValue : null;

    const dataSource = useMemo(() => {
        if (!selectedValue || !effectiveLabel) return documents;
        if (documents.some((d) => d.id === selectedValue)) return documents;
        return [{ id: selectedValue, label: effectiveLabel }, ...documents];
    }, [documents, selectedValue, effectiveLabel]);

    return (
        <div className="w-full min-w-0 shrink-0">
            <HeaderSelectBox
                ref={selectBoxRef}
                dataSource={dataSource}
                valueExpr="id"
                displayExpr="label"
                value={selectValue}
                disabled={disabled || Boolean(value && !effectiveLabel)}
                searchEnabled={true}
                showClearButton={true}
                stylingMode="filled"
                inputAttr={{ autoComplete: "off" }}
                onInitialized={(e: {
                    component?: { option?: (name: string, value?: unknown) => void };
                }) => {
                    if (!selectValue) {
                        e.component?.option?.("value", null);
                        e.component?.option?.("text", "");
                    }
                }}
                onValueChanged={(e) => {
                    if (!e.event || disabled || e.value === selectedValue) return;
                    const item = e.component?.option?.("selectedItem") as
                        | DocumentSearchOption
                        | null
                        | undefined;
                    setPinnedLabel(item?.label?.trim() || null);
                    setSelectedValue(e.value || null);
                    navigateDocumentDetail(router, e.value || null);
                }}
                placeholder={
                    value && !effectiveLabel
                        ? "Cargando comprobante..."
                        : "Buscar comprobante por número o estado..."
                }
            />
        </div>
    );
}
