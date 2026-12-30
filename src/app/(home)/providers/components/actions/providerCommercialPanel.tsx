"use client";

import { useCallback, useEffect, useState } from "react";
import { Button, SelectBox } from "@repo/devextreme";
import { NumberBox } from "devextreme-react/number-box";
import { CheckBox } from "devextreme-react/check-box";
import notify from "devextreme/ui/notify";
import { useAuth } from "@repo/auth";
import {
    IFAccount,
    IFPaymentTerm,
    IFProviderUpdate,
    IFPurchasePolicyUpdate,
} from "@repo/api-contracts/erp";
import { providerService } from "@repo/erp-services/location_services/provider.service";
import { paymentTermsService } from "@repo/erp-services/payments_services/paymentTerms.service";
import { accountsService } from "@repo/erp-services/accountant/accounts.service";
import { purchasePolicyService } from "@repo/erp-services/procurement/purchasePolicy.service";

interface ProviderCommercialPanelProps {
    supplierId: string;
    canModify: boolean;
}

type TCommercialDraft = {
    paymentTermId: string;
    accountDebitId: string;
    accountCreditId: string;
    poRequired: boolean;
    grRequired: boolean;
    priceMatchTolerancePct: number | null;
};

function parsePurchasePolicy(raw: unknown): Pick<
    TCommercialDraft,
    "poRequired" | "grRequired" | "priceMatchTolerancePct"
> {
    const obj =
        raw && typeof raw === "object"
            ? (raw as Record<string, unknown>)
            : {};
    const nested =
        obj.policy && typeof obj.policy === "object"
            ? (obj.policy as Record<string, unknown>)
            : obj.purchase_policy && typeof obj.purchase_policy === "object"
              ? (obj.purchase_policy as Record<string, unknown>)
              : obj;

    const tol =
        nested.price_match_tolerance_pct ??
        nested.priceMatchTolerancePct ??
        null;

    return {
        poRequired: Boolean(nested.po_required ?? nested.poRequired ?? false),
        grRequired: Boolean(nested.gr_required ?? nested.grRequired ?? false),
        priceMatchTolerancePct:
            tol === null || tol === undefined || tol === ""
                ? null
                : Number(tol),
    };
}

/** Condiciones comerciales: plan de pago, cuentas y política de compra. Fiscal RO. */
export default function ProviderCommercialPanel({
    supplierId,
    canModify,
}: ProviderCommercialPanelProps) {
    const { token, currentCompany } = useAuth();
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [providerBase, setProviderBase] = useState<{
        name: string;
        code: string;
        taxId: string;
        email: string;
        countryIsoCode: string;
        stateCode: string;
        cityId?: string;
        cityCode?: string | null;
        taxData?: { ivaCondition: string };
    } | null>(null);
    const [fiscalLabel, setFiscalLabel] = useState("—");
    const [draft, setDraft] = useState<TCommercialDraft>({
        paymentTermId: "",
        accountDebitId: "",
        accountCreditId: "",
        poRequired: false,
        grRequired: false,
        priceMatchTolerancePct: null,
    });
    const [paymentTerms, setPaymentTerms] = useState<IFPaymentTerm[]>([]);
    const [accounts, setAccounts] = useState<IFAccount[]>([]);

    const load = useCallback(async () => {
        if (!token || !supplierId) return;
        setLoading(true);
        try {
            const [full, byId, policyRaw] = await Promise.all([
                providerService.getFull(supplierId, token, currentCompany?.id),
                providerService
                    .getById(supplierId, token, currentCompany?.id)
                    .catch(() => null),
                purchasePolicyService
                    .getSupplier(supplierId, token, currentCompany?.id)
                    .catch(() => null),
            ]);

            setProviderBase({
                name: full.name || byId?.name || "",
                code: full.code || byId?.code || "",
                taxId: full.taxId || byId?.taxId || "",
                email: full.email || byId?.email || "",
                countryIsoCode:
                    full.countryIsoCode || byId?.countryIsoCode || "AR",
                stateCode: full.stateCode || byId?.stateCode || "",
                cityId: full.cityId || byId?.cityId,
                cityCode: full.cityCode || byId?.cityCode || null,
                taxData: full.taxData || byId?.taxData,
            });

            const fiscalId =
                byId?.fiscalPositionId ?? full.fiscalPositionId ?? null;
            const fiscalCode =
                byId?.fiscalPositionCode ?? full.fiscalPositionCode ?? null;
            const fiscalName =
                byId?.fiscalPositionName ?? full.fiscalPositionName ?? null;
            setFiscalLabel(
                [fiscalCode, fiscalName].filter(Boolean).join(" — ") ||
                    (fiscalId ? String(fiscalId) : "—")
            );

            const policy = parsePurchasePolicy(policyRaw);
            setDraft({
                paymentTermId: full.paymentTermId || "",
                accountDebitId:
                    full.accountDebitId || byId?.accountDebitId || "",
                accountCreditId:
                    full.accountCreditId || byId?.accountCreditId || "",
                ...policy,
            });
        } catch (error) {
            notify(
                error instanceof Error
                    ? error.message
                    : "No se pudieron cargar las condiciones",
                "error",
                3500
            );
        } finally {
            setLoading(false);
        }
    }, [token, supplierId, currentCompany?.id]);

    useEffect(() => {
        void load();
    }, [load]);

    useEffect(() => {
        if (!token) return;
        paymentTermsService
            .getAll(token, currentCompany?.id)
            .then((res) => setPaymentTerms(res.items || []))
            .catch(() => setPaymentTerms([]));
    }, [token, currentCompany?.id]);

    useEffect(() => {
        if (!token || !currentCompany?.id) return;
        accountsService
            .getAll(token, currentCompany.id, { limit: 500 })
            .then((res) =>
                setAccounts(
                    (res.items || []).filter((a) => a.status === "active")
                )
            )
            .catch(() => setAccounts([]));
    }, [token, currentCompany?.id]);

    const handleSave = async () => {
        if (!token || !canModify || !providerBase) return;
        setSaving(true);
        try {
            const updateData: IFProviderUpdate = {
                name: providerBase.name,
                countryIsoCode: providerBase.countryIsoCode || "AR",
                stateCode: providerBase.stateCode || "",
                taxData: {
                    ivaCondition:
                        providerBase.taxData?.ivaCondition ||
                        "Responsable Inscripto",
                },
                email: providerBase.email,
                code: providerBase.code,
                taxId: providerBase.taxId,
                cityId: providerBase.cityId,
                cityCode: providerBase.cityCode,
                paymentTermId: draft.paymentTermId || null,
                accountDebitId: draft.accountDebitId || null,
                accountCreditId: draft.accountCreditId || null,
            };

            const policyData: IFPurchasePolicyUpdate = {
                poRequired: draft.poRequired,
                grRequired: draft.grRequired,
                priceMatchTolerancePct: draft.priceMatchTolerancePct,
            };

            await Promise.all([
                providerService.update(
                    supplierId,
                    updateData,
                    token,
                    currentCompany?.id
                ),
                purchasePolicyService.updateSupplier(
                    supplierId,
                    policyData,
                    token,
                    currentCompany?.id
                ),
            ]);

            notify("Condiciones guardadas", "success", 2500);
            await load();
        } catch (error) {
            notify(
                error instanceof Error
                    ? error.message
                    : "No se pudieron guardar las condiciones",
                "error",
                3500
            );
        } finally {
            setSaving(false);
        }
    };

    const accountDisplay = (item: IFAccount) =>
        item ? `${item.name} (${item.code})` : "";

    if (loading && !providerBase) {
        return (
            <p className="py-8 text-center text-sm text-main/50 m-0 animate-pulse">
                Cargando condiciones...
            </p>
        );
    }

    return (
        <div className="flex flex-col gap-3 min-h-0 h-full p-1 overflow-y-auto custom-scrollbar">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                <div className="md:col-span-2">
                    <label className="text-xs text-main/60 mb-0.5 block">
                        Posición fiscal
                    </label>
                    <div className="rounded-dx bg-primary-0 border border-main/10 px-2.5 py-1.5 text-sm text-main/80">
                        {fiscalLabel}
                    </div>
                    <p className="text-[11px] text-main/45 m-0 mt-0.5">
                        Solo lectura: el PATCH de proveedor no incluye
                        fiscal_position_id
                    </p>
                </div>

                <div>
                    <label className="text-xs text-main/60 mb-0.5 block">
                        Plan de pago
                    </label>
                    <SelectBox
                        dataSource={paymentTerms}
                        valueExpr="id"
                        displayExpr="name"
                        value={draft.paymentTermId || null}
                        onValueChanged={(e) => {
                            if (!e.event) return;
                            setDraft((d) => ({
                                ...d,
                                paymentTermId: e.value || "",
                            }));
                        }}
                        placeholder={
                            paymentTerms.length
                                ? "Seleccionar..."
                                : "Cargando opciones..."
                        }
                        disabled={!canModify || !paymentTerms.length}
                        searchEnabled
                        showClearButton
                        width="100%"
                    />
                </div>

                <div>
                    <label className="text-xs text-main/60 mb-0.5 block">
                        Tolerancia precio (%)
                    </label>
                    <NumberBox
                        value={draft.priceMatchTolerancePct ?? undefined}
                        onValueChanged={(e) =>
                            setDraft((d) => ({
                                ...d,
                                priceMatchTolerancePct:
                                    e.value === null || e.value === undefined
                                        ? null
                                        : Number(e.value),
                            }))
                        }
                        min={0}
                        showSpinButtons
                        stylingMode="filled"
                        className="!rounded-dx"
                        disabled={!canModify}
                    />
                </div>

                <div>
                    <label className="text-xs text-main/60 mb-0.5 block">
                        Cuenta débito
                    </label>
                    <SelectBox
                        dataSource={accounts}
                        valueExpr="id"
                        displayExpr={accountDisplay}
                        searchExpr={["name", "code"]}
                        value={draft.accountDebitId || null}
                        onValueChanged={(e) => {
                            if (!e.event) return;
                            setDraft((d) => ({
                                ...d,
                                accountDebitId: e.value || "",
                            }));
                        }}
                        placeholder={
                            accounts.length
                                ? "Seleccionar..."
                                : "Cargando opciones..."
                        }
                        disabled={!canModify || !accounts.length}
                        searchEnabled
                        showClearButton
                        width="100%"
                    />
                </div>

                <div>
                    <label className="text-xs text-main/60 mb-0.5 block">
                        Cuenta crédito
                    </label>
                    <SelectBox
                        dataSource={accounts}
                        valueExpr="id"
                        displayExpr={accountDisplay}
                        searchExpr={["name", "code"]}
                        value={draft.accountCreditId || null}
                        onValueChanged={(e) => {
                            if (!e.event) return;
                            setDraft((d) => ({
                                ...d,
                                accountCreditId: e.value || "",
                            }));
                        }}
                        placeholder={
                            accounts.length
                                ? "Seleccionar..."
                                : "Cargando opciones..."
                        }
                        disabled={!canModify || !accounts.length}
                        searchEnabled
                        showClearButton
                        width="100%"
                    />
                </div>

                <div className="md:col-span-2 flex flex-wrap gap-4 pt-1">
                    <CheckBox
                        text="OC requerida"
                        value={draft.poRequired}
                        disabled={!canModify}
                        onValueChanged={(e) =>
                            setDraft((d) => ({
                                ...d,
                                poRequired: Boolean(e.value),
                            }))
                        }
                    />
                    <CheckBox
                        text="Remito requerido"
                        value={draft.grRequired}
                        disabled={!canModify}
                        onValueChanged={(e) =>
                            setDraft((d) => ({
                                ...d,
                                grRequired: Boolean(e.value),
                            }))
                        }
                    />
                </div>
            </div>

            {canModify && (
                <div className="flex justify-end shrink-0 pt-1">
                    <Button
                        text={saving ? "Guardando..." : "Guardar condiciones"}
                        type="default"
                        stylingMode="contained"
                        className="!bg-focus-300 !text-variant"
                        disabled={saving || loading}
                        onClick={() => void handleSave()}
                    />
                </div>
            )}
        </div>
    );
}
