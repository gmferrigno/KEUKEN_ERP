export const DOCUMENT_STATUSES = [
    { id: "draft", name: "Borrador" },
    { id: "validated", name: "Validado" },
    { id: "authorized", name: "Autorizado" },
    { id: "sent", name: "Enviado" },
    { id: "paid", name: "Pagado" },
    { id: "rejected", name: "Rechazado" },
    { id: "cancelled", name: "Anulado" },
] as const;

export function getDocumentStatusLabel(status: string | null | undefined): string {
    if (!status) return "—";
    const found = DOCUMENT_STATUSES.find(
        (s) => s.id === status.toLowerCase()
    );
    return found?.name ?? status;
}

export interface DocumentLifecycleFlags {
    canValidate: boolean;
    canRequestCae: boolean;
    canAuthorize: boolean;
    canReject: boolean;
    canSend: boolean;
    canCancel: boolean;
}

/** Acciones de ciclo disponibles según status (sin PDF ni alta). */
export function getDocumentLifecycleFlags(
    status: string | null | undefined
): DocumentLifecycleFlags {
    const s = (status || "").toLowerCase();
    return {
        canValidate: s === "draft",
        canRequestCae: s === "validated",
        canAuthorize: s === "validated",
        canReject: s === "validated",
        canSend: s === "authorized",
        canCancel: Boolean(s) && s !== "cancelled" && s !== "rejected",
    };
}
