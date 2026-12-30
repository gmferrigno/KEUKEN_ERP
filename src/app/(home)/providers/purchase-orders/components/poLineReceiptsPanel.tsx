"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@repo/devextreme";
import notify from "devextreme/ui/notify";
import { useAuth } from "@/contexts/AuthContext";
import { ApiError } from "@repo/erp-api-client";
import { IFPoLineReceipt } from "@repo/api-contracts/erp";
import { inboundReceiptsService } from "@repo/erp-services/procurement/inboundReceipts.service";
import { asString, formatDate } from "../lib/poFields";

interface Props {
    purchaseOrderId: string;
    lineId: string;
    lineLabel?: string;
    onClose: () => void;
}

/** Historial de recepciones de una línea de OC (`GET …/lines/{line_id}/receipts`). */
export default function PoLineReceiptsPanel({
    purchaseOrderId,
    lineId,
    lineLabel,
    onClose,
}: Props) {
    const { token, currentCompany } = useAuth();
    const [loading, setLoading] = useState(false);
    const [rows, setRows] = useState<IFPoLineReceipt[]>([]);

    const load = useCallback(async () => {
        if (!token || !currentCompany?.id || !purchaseOrderId || !lineId) return;
        setLoading(true);
        try {
            const data = await inboundReceiptsService.getPoLineReceipts(
                purchaseOrderId,
                lineId,
                token,
                currentCompany.id
            );
            setRows(data || []);
        } catch (error) {
            const msg =
                error instanceof ApiError
                    ? error.message
                    : error instanceof Error
                      ? error.message
                      : "No se pudieron cargar las recepciones";
            notify(msg, "error", 3500);
            setRows([]);
        } finally {
            setLoading(false);
        }
    }, [token, currentCompany?.id, purchaseOrderId, lineId]);

    useEffect(() => {
        void load();
    }, [load]);

    return (
        <div className="flex flex-col gap-2 border border-focus-500/30 rounded-dx bg-primary-0/60 p-2.5">
            <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                    <div className="text-xs font-semibold text-main truncate">
                        Recepciones de línea
                        {lineLabel ? ` · ${lineLabel}` : ""}
                    </div>
                    <div className="text-[11px] text-main/50 truncate">
                        {lineId}
                    </div>
                </div>
                <div className="flex gap-1 shrink-0">
                    <Button
                        icon="refresh"
                        stylingMode="text"
                        hint="Actualizar"
                        disabled={loading}
                        onClick={() => void load()}
                    />
                    <Button
                        icon="close"
                        stylingMode="text"
                        hint="Cerrar"
                        onClick={onClose}
                    />
                </div>
            </div>

            {loading ? (
                <p className="text-xs text-main/50 m-0 animate-pulse py-2">
                    Cargando recepciones…
                </p>
            ) : rows.length === 0 ? (
                <p className="text-xs text-main/55 m-0 py-2">
                    Sin recepciones para esta línea
                </p>
            ) : (
                <div className="max-h-40 overflow-auto border border-main/10 rounded-dx">
                    {rows.map((row, idx) => (
                        <div
                            key={row.id || idx}
                            className={`flex justify-between gap-2 px-2 py-1.5 text-xs border-b border-main/5 last:border-0 ${
                                idx % 2 === 0 ? "bg-primary-0" : "bg-primary-500/40"
                            }`}
                        >
                            <div className="min-w-0">
                                <div className="text-main font-medium">
                                    qty {asString(row.productUomQty, "—")}
                                    {row.state ? ` · ${row.state}` : ""}
                                </div>
                                <div className="text-main/55 truncate">
                                    recepción{" "}
                                    {row.inboundReceiptId
                                        ? String(row.inboundReceiptId).slice(0, 8) + "…"
                                        : "—"}
                                </div>
                            </div>
                            <div className="text-main/50 shrink-0">
                                {formatDate(row.createdAt)}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
