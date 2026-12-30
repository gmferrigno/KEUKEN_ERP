"use client";

import { useCallback, useEffect, useState } from "react";
import { Popup, Position, ToolbarItem } from "devextreme-react/popup";
import { Button } from "@repo/devextreme";
import {
    GenericCardSkeleton,
    GenericSectionCard,
    GenericTabs,
    type ITabItem,
} from "@repo/custom-components";
import notify from "devextreme/ui/notify";
import { useAuth } from "@/contexts/AuthContext";
import { ApiError } from "@repo/erp-api-client";
import { IFPaymentOrder } from "@repo/api-contracts/erp";
import { paymentOrdersService } from "@repo/erp-services/accountant/paymentOrders.service";
import {
    AUTHORIZABLE_STATES,
    CANCELABLE_STATES,
    EDITABLE_STATES,
    formatDate,
    formatMoney,
    REJECTABLE_STATES,
    stateLabel,
    SUBMITTABLE_STATES,
} from "../lib/paymentOrderFields";

interface Props {
    isOpen: boolean;
    orderId: string | null;
    refreshNonce?: number;
    canModify?: boolean;
    onClose: () => void;
    onChanged: () => void;
    onEdit: (order: IFPaymentOrder) => void;
}

const mapError = (error: unknown, fallback: string) => {
    if (error instanceof ApiError && error.message) return error.message;
    if (error instanceof Error && error.message) return error.message;
    return fallback;
};

export default function PaymentOrderDetailModal({
    isOpen,
    orderId,
    refreshNonce = 0,
    canModify = false,
    onClose,
    onChanged,
    onEdit,
}: Props) {
    const { token, currentCompany } = useAuth();
    const [loading, setLoading] = useState(false);
    const [busy, setBusy] = useState<string | null>(null);
    const [order, setOrder] = useState<IFPaymentOrder | null>(null);

    const load = useCallback(async () => {
        if (!token || !currentCompany?.id || !orderId) return;
        setLoading(true);
        try {
            const data = await paymentOrdersService.getById(
                orderId,
                token,
                currentCompany.id
            );
            setOrder(data);
        } catch (error) {
            notify(mapError(error, "Error al cargar la orden"), "error", 3500);
            setOrder(null);
        } finally {
            setLoading(false);
        }
    }, [token, currentCompany?.id, orderId]);

    useEffect(() => {
        if (!isOpen || !orderId) return;
        void load();
    }, [isOpen, orderId, refreshNonce, load]);

    const state = String(order?.state || "").toLowerCase();
    const canEdit = canModify && EDITABLE_STATES.has(state);
    const canSubmit = canModify && SUBMITTABLE_STATES.has(state);
    const canAuthorize = canModify && AUTHORIZABLE_STATES.has(state);
    const canReject = canModify && REJECTABLE_STATES.has(state);
    const canCancel = canModify && CANCELABLE_STATES.has(state);

    const runAction = async (
        key: string,
        action: () => Promise<void>,
        successMessage: string
    ) => {
        if (!token || !currentCompany?.id || !orderId || busy) return;
        setBusy(key);
        try {
            await action();
            notify(successMessage, "success", 2500);
            onChanged();
            await load();
        } catch (error) {
            notify(mapError(error, "No se pudo completar la acción"), "error", 4000);
        } finally {
            setBusy(null);
        }
    };

    const summaryTab = (
        <div className="flex flex-col gap-3">
            {loading || !order ? (
                <GenericCardSkeleton title="Cabecera" rows={3} />
            ) : (
                <GenericSectionCard
                    title="Cabecera"
                    className="!border-variant/20"
                    bodyClassName="grid grid-cols-2 gap-3 !border-variant/20"
                >
                    <div>
                        <span className="text-main/60 text-xs">Estado</span>
                        <div className="font-semibold">{stateLabel(order.state)}</div>
                    </div>
                    <div>
                        <span className="text-main/60 text-xs">Proveedor</span>
                        <div className="font-semibold truncate">{order.supplierId}</div>
                    </div>
                    <div>
                        <span className="text-main/60 text-xs">Referencia</span>
                        <div className="font-semibold">{order.reference || "—"}</div>
                    </div>
                    <div>
                        <span className="text-main/60 text-xs">Autorizada</span>
                        <div className="font-semibold">
                            {formatDate(order.authorizedAt)}
                        </div>
                    </div>
                    <div>
                        <span className="text-main/60 text-xs">Total líneas</span>
                        <div className="font-semibold">
                            {formatMoney(order.totalLines)}
                        </div>
                    </div>
                    <div>
                        <span className="text-main/60 text-xs">Total medios</span>
                        <div className="font-semibold">
                            {formatMoney(order.totalMeans)}
                        </div>
                    </div>
                    <div>
                        <span className="text-main/60 text-xs">Total retenciones</span>
                        <div className="font-semibold">
                            {formatMoney(order.totalWithholdings)}
                        </div>
                    </div>
                    <div className="col-span-2">
                        <span className="text-main/60 text-xs">Nota</span>
                        <div className="font-semibold">{order.note || "—"}</div>
                    </div>
                </GenericSectionCard>
            )}

            <div className="flex flex-wrap gap-2">
                {canSubmit && (
                    <Button
                        text={busy === "submit" ? "Enviando…" : "Enviar"}
                        type="default"
                        stylingMode="contained"
                        disabled={!!busy}
                        onClick={() =>
                            void runAction(
                                "submit",
                                async () => {
                                    await paymentOrdersService.submit(
                                        orderId!,
                                        token!,
                                        currentCompany!.id
                                    );
                                },
                                "Orden enviada"
                            )
                        }
                        className="!bg-focus-300 !text-variant !rounded-dx"
                    />
                )}
                {canAuthorize && (
                    <Button
                        text={busy === "authorize" ? "Autorizando…" : "Autorizar"}
                        type="success"
                        stylingMode="contained"
                        disabled={!!busy}
                        onClick={() =>
                            void runAction(
                                "authorize",
                                async () => {
                                    await paymentOrdersService.authorize(
                                        orderId!,
                                        token!,
                                        currentCompany!.id
                                    );
                                },
                                "Orden autorizada"
                            )
                        }
                    />
                )}
                {canReject && (
                    <Button
                        text="Rechazar"
                        type="danger"
                        stylingMode="outlined"
                        disabled={!!busy}
                        onClick={() =>
                            void runAction(
                                "reject",
                                async () => {
                                    await paymentOrdersService.reject(
                                        orderId!,
                                        token!,
                                        currentCompany!.id
                                    );
                                },
                                "Orden rechazada"
                            )
                        }
                    />
                )}
                {canCancel && (
                    <Button
                        text="Cancelar"
                        type="danger"
                        stylingMode="text"
                        disabled={!!busy}
                        onClick={() =>
                            void runAction(
                                "cancel",
                                async () => {
                                    await paymentOrdersService.cancel(
                                        orderId!,
                                        token!,
                                        currentCompany!.id
                                    );
                                },
                                "Orden cancelada"
                            )
                        }
                    />
                )}
                {canEdit && order && (
                    <Button
                        text="Editar"
                        stylingMode="outlined"
                        disabled={!!busy}
                        onClick={() => onEdit(order)}
                    />
                )}
            </div>
            <p className="text-xs text-main/55 m-0">
                Ciclo: borrador → enviar → autorizar. Edición solo en borrador.
            </p>
        </div>
    );

    const linesTab = (
        <div className="max-h-72 overflow-auto border border-main/10 rounded-dx">
            {loading ? (
                <GenericCardSkeleton title="Líneas" rows={3} />
            ) : !order?.lines?.length ? (
                <p className="text-sm text-main/60 p-2">Sin líneas</p>
            ) : (
                order.lines.map((line, idx) => (
                    <div
                        key={line.id || idx}
                        className="flex justify-between gap-2 px-3 py-2 border-b border-main/5 last:border-0 text-sm"
                    >
                        <span className="truncate">{line.documentId}</span>
                        <span className="font-medium">{formatMoney(line.amount)}</span>
                    </div>
                ))
            )}
        </div>
    );

    const meansTab = (
        <div className="max-h-72 overflow-auto border border-main/10 rounded-dx">
            {loading ? (
                <GenericCardSkeleton title="Medios" rows={3} />
            ) : !order?.means?.length ? (
                <p className="text-sm text-main/60 p-2">Sin medios</p>
            ) : (
                order.means.map((mean, idx) => (
                    <div
                        key={mean.id || idx}
                        className="flex justify-between gap-2 px-3 py-2 border-b border-main/5 last:border-0 text-sm"
                    >
                        <div className="min-w-0">
                            <div className="truncate">{mean.paymentMethodId}</div>
                            <div className="text-xs text-main/55">
                                {mean.reference || mean.cashRegisterId || "—"}
                            </div>
                        </div>
                        <span className="font-medium">{formatMoney(mean.amount)}</span>
                    </div>
                ))
            )}
        </div>
    );

    const whTab = (
        <div className="max-h-72 overflow-auto border border-main/10 rounded-dx">
            {loading ? (
                <GenericCardSkeleton title="Retenciones" rows={3} />
            ) : !order?.withholdings?.length ? (
                <p className="text-sm text-main/60 p-2">Sin retenciones</p>
            ) : (
                order.withholdings.map((wh, idx) => (
                    <div
                        key={wh.id || idx}
                        className="flex justify-between gap-2 px-3 py-2 border-b border-main/5 last:border-0 text-sm"
                    >
                        <div className="min-w-0">
                            <div className="truncate">
                                {wh.withholdingTaxCode || wh.withholdingTaxId}
                            </div>
                            <div className="text-xs text-main/55">
                                {wh.certificateNumber || "Sin certificado"}
                            </div>
                        </div>
                        <span className="font-medium">{formatMoney(wh.amount)}</span>
                    </div>
                ))
            )}
        </div>
    );

    const tabs: ITabItem[] = [
        { id: "summary", label: "Resumen", content: summaryTab },
        {
            id: "lines",
            label: `Líneas (${order?.lines?.length ?? 0})`,
            content: linesTab,
        },
        {
            id: "means",
            label: `Medios (${order?.means?.length ?? 0})`,
            content: meansTab,
        },
        {
            id: "withholdings",
            label: `Retenciones (${order?.withholdings?.length ?? 0})`,
            content: whTab,
        },
    ];

    return (
        <Popup
            visible={isOpen && !!orderId}
            onHiding={onClose}
            dragEnabled={false}
            hideOnOutsideClick
            showCloseButton
            showTitle
            title={order ? `Orden ${order.id.slice(0, 8)}…` : "Orden de pago"}
            width={760}
            height="auto"
            maxHeight="90vh"
            className="custom-popup"
            deferRendering={false}
        >
            <Position at="center" my="center" />
            <div className="p-4 text-main">
                <GenericTabs tabs={tabs} defaultTabId="summary" />
            </div>
            <ToolbarItem
                widget="dxButton"
                toolbar="bottom"
                location="after"
                options={{ text: "Cerrar", onClick: onClose }}
            />
        </Popup>
    );
}
