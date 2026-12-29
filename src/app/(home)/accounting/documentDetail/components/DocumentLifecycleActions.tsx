"use client";

import { useCallback, useMemo, useState } from "react";
import notify from "devextreme/ui/notify";
import { canDo, hasScope } from "@repo/access";
import { Button } from "@repo/devextreme";
import { IFDocumentCaeResult, IFDocumentFull } from "@repo/api-contracts/erp";
import { documentsService } from "@repo/erp-services/documents.service";
import { parseDocumentError } from "@repo/erp-services/errors/documents.errors";
import { useAuth } from "@/contexts/AuthContext";
import { getDocumentLifecycleFlags } from "@/app/lib/constants/document.constants";
import { asString, pickField } from "../lib/recordFields";
import CancelDocumentModal from "./CancelDocumentModal";
import RejectDocumentModal from "./RejectDocumentModal";

const FISCAL_WRITE_SCOPE = "documents:fiscal:write";

interface DocumentLifecycleActionsProps {
    documentId: string;
    detail: IFDocumentFull;
    onChanged: () => void;
    onEditDraft?: () => void;
}

/** Acciones de ciclo: validar → CAE → autorizar → enviar; rechazar; anular. */
export default function DocumentLifecycleActions({
    documentId,
    detail,
    onChanged,
    onEditDraft,
}: DocumentLifecycleActionsProps) {
    const { token, currentCompany, permissions, isSuperAdmin, effectiveScopes } = useAuth();
    const [busy, setBusy] = useState<string | null>(null);
    const [caeResult, setCaeResult] = useState<IFDocumentCaeResult | null>(null);
    const [caeAttempted, setCaeAttempted] = useState(false);
    const [rejectOpen, setRejectOpen] = useState(false);
    const [cancelOpen, setCancelOpen] = useState(false);

    const header = detail.header;
    const status = asString(pickField(header, "status"), "").toLowerCase();
    const documentLabel =
        asString(pickField(header, "document_number", "documentNumber"), "") ||
        documentId;
    const customerId = pickField(header, "customer_id", "customerId");
    const isSale = Boolean(customerId);
    const isPaid = status === "paid" || pickField(header, "is_paid", "isPaid") === true;

    const canWriteDocs =
        isSuperAdmin ||
        (permissions ? canDo("modify", ["issuanceConfig"], permissions) : false);
    const canFiscal =
        isSuperAdmin ||
        hasScope(effectiveScopes, FISCAL_WRITE_SCOPE) ||
        hasScope(effectiveScopes, "documents:documents:write") ||
        canWriteDocs;

    const flags = useMemo(() => getDocumentLifecycleFlags(status), [status]);

    const runAction = useCallback(
        async (key: string, action: () => Promise<void>, successMessage: string) => {
            if (!token || busy) return;
            setBusy(key);
            try {
                await action();
                notify(successMessage, "success", 3000);
                onChanged();
            } catch (error) {
                const parsed = parseDocumentError(error, "No se pudo completar la acción");
                notify(parsed.message, "error", parsed.canRetryCae ? 5000 : 4000);
            } finally {
                setBusy(null);
            }
        },
        [token, busy, onChanged]
    );

    const clearCae = () => {
        setCaeResult(null);
        setCaeAttempted(false);
    };

    const handleValidate = () =>
        void runAction(
            "validate",
            async () => {
                await documentsService.validate(documentId, token!, currentCompany?.id);
                clearCae();
            },
            "Comprobante validado"
        );

    const handleRequestCae = () => {
        if (!token || busy) return;
        setBusy("cae");
        setCaeAttempted(true);
        void (async () => {
            try {
                const result = await documentsService.requestCae(
                    documentId,
                    { companyId: currentCompany?.id ?? null },
                    token
                );
                setCaeResult(result);
                notify(
                    "CAE obtenido. Todavía no autoriza: usá Autorizar para completar.",
                    "success",
                    4000
                );
            } catch (error) {
                setCaeResult(null);
                const parsed = parseDocumentError(error, "No se pudo solicitar el CAE");
                notify(
                    parsed.canRetryCae
                        ? `${parsed.message} Usá Reintentar CAE.`
                        : parsed.message,
                    "error",
                    5000
                );
            } finally {
                setBusy(null);
            }
        })();
    };

    const handleAuthorize = () => {
        if (!caeResult?.authorizationRef) {
            notify(
                "Primero pedí el CAE. Sus datos se reenvían al autorizar.",
                "warning",
                4000
            );
            return;
        }
        void runAction(
            "authorize",
            async () => {
                await documentsService.authorize(
                    documentId,
                    {
                        companyId: currentCompany?.id ?? null,
                        authorizationRef: caeResult.authorizationRef,
                        additionalData: caeResult.additionalData,
                    },
                    token!
                );
                clearCae();
            },
            "Comprobante autorizado"
        );
    };

    const handleSend = () =>
        void runAction(
            "send",
            async () => {
                await documentsService.send(
                    documentId,
                    {
                        companyId: currentCompany?.id ?? null,
                        delivery: { channel: "erp", source: "documentDetail" },
                    },
                    token!
                );
            },
            "Comprobante enviado"
        );

    const handleReject = (reason: string) =>
        void runAction(
            "reject",
            async () => {
                await documentsService.reject(
                    documentId,
                    { companyId: currentCompany?.id ?? null, reason },
                    token!
                );
                setRejectOpen(false);
                clearCae();
            },
            "Comprobante rechazado"
        );

    const handleCancel = (reason: string | undefined) =>
        void runAction(
            "cancel",
            async () => {
                await documentsService.cancel(
                    documentId,
                    { reason },
                    token!,
                    currentCompany?.id
                );
                setCancelOpen(false);
                clearCae();
            },
            "Comprobante anulado"
        );

    const scheduleRows = detail.payment?.schedule ?? [];
    const canExpandSchedule =
        canWriteDocs &&
        isSale &&
        (status === "draft" || status === "validated") &&
        scheduleRows.length === 0 &&
        (detail.lines?.length ?? 0) > 0;

    const canEditDraft =
        canWriteDocs &&
        Boolean(onEditDraft) &&
        (status === "draft" || status === "rejected");

    const handleExpandSchedule = () =>
        void runAction(
            "expand",
            async () => {
                await documentsService.expandPaymentSchedule(
                    documentId,
                    token!,
                    currentCompany?.id
                );
            },
            "Plan de cuotas generado"
        );

    const showBar =
        canWriteDocs &&
        (canEditDraft ||
            canExpandSchedule ||
            flags.canValidate ||
            flags.canRequestCae ||
            flags.canAuthorize ||
            flags.canReject ||
            flags.canSend ||
            flags.canCancel);

    if (!showBar) return null;

    return (
        <>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
                {canEditDraft && (
                    <Button
                        text="Editar borrador"
                        stylingMode="outlined"
                        disabled={Boolean(busy)}
                        onClick={onEditDraft}
                    />
                )}
                {canExpandSchedule && (
                    <Button
                        text={
                            busy === "expand"
                                ? "Generando cuotas..."
                                : "Generar plan de cuotas"
                        }
                        stylingMode="outlined"
                        disabled={Boolean(busy)}
                        onClick={handleExpandSchedule}
                    />
                )}
                {flags.canValidate && (
                    <Button
                        text={busy === "validate" ? "Validando..." : "Validar"}
                        type="default"
                        stylingMode="contained"
                        disabled={Boolean(busy)}
                        onClick={handleValidate}
                        className="!bg-focus-300 !text-variant"
                    />
                )}
                {flags.canRequestCae && canFiscal && (
                    <Button
                        text={
                            busy === "cae"
                                ? "Pidiendo CAE..."
                                : caeAttempted && !caeResult
                                  ? "Reintentar CAE"
                                  : caeResult
                                    ? "Volver a pedir CAE"
                                    : "Pedir CAE"
                        }
                        type="default"
                        stylingMode="outlined"
                        disabled={Boolean(busy)}
                        onClick={handleRequestCae}
                    />
                )}
                {flags.canAuthorize && canFiscal && (
                    <Button
                        text={busy === "authorize" ? "Autorizando..." : "Autorizar"}
                        type="default"
                        stylingMode="contained"
                        disabled={Boolean(busy) || !caeResult?.authorizationRef}
                        onClick={handleAuthorize}
                        className="!bg-focus-300 !text-variant"
                        hint={
                            caeResult
                                ? `CAE: ${caeResult.authorizationRef}`
                                : "Pedí el CAE antes de autorizar"
                        }
                    />
                )}
                {flags.canSend && (
                    <Button
                        text={busy === "send" ? "Enviando..." : "Enviar"}
                        type="default"
                        stylingMode="contained"
                        disabled={Boolean(busy)}
                        onClick={handleSend}
                        className="!bg-focus-300 !text-variant"
                    />
                )}
                {flags.canReject && (
                    <Button
                        text="Rechazar"
                        type="danger"
                        stylingMode="outlined"
                        disabled={Boolean(busy)}
                        onClick={() => setRejectOpen(true)}
                    />
                )}
                {flags.canCancel && (
                    <Button
                        text="Anular"
                        type="danger"
                        stylingMode="outlined"
                        disabled={Boolean(busy)}
                        onClick={() => setCancelOpen(true)}
                    />
                )}
                {caeResult && flags.canAuthorize && (
                    <span className="text-xs text-main/55">
                        CAE listo: {caeResult.authorizationRef}
                    </span>
                )}
            </div>

            <RejectDocumentModal
                isOpen={rejectOpen}
                documentLabel={documentLabel}
                saving={busy === "reject"}
                onClose={() => setRejectOpen(false)}
                onConfirm={handleReject}
            />
            <CancelDocumentModal
                isOpen={cancelOpen}
                documentLabel={documentLabel}
                isSale={isSale}
                isPaid={isPaid}
                saving={busy === "cancel"}
                onClose={() => setCancelOpen(false)}
                onConfirm={handleCancel}
            />
        </>
    );
}
