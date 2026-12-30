"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { DateBox } from "devextreme-react/date-box";
import { TextBox } from "devextreme-react/text-box";
import CustomStore from "devextreme/data/custom_store";
import notify from "devextreme/ui/notify";
import { canDo, PERMISSIONS_CONSTANTS } from "@repo/access";
import { GenericSectionCard } from "@repo/custom-components";
import {
    Button,
    GenericDataGrid,
    IGenericDataGridColumn,
    SelectBox,
} from "@repo/devextreme";
import {
    IFBranch,
    IFCurrentAccountBalance,
    IFCurrentAccountMovement,
} from "@repo/api-contracts/erp";
import { useAuth } from "@/contexts/AuthContext";
import { currentAccountsService } from "@repo/erp-services/accountant/currentAccounts.service";
import { customersService } from "@repo/erp-services/partners/customers.service";
import { providerService } from "@repo/erp-services/location_services/provider.service";
import { branchesService } from "@repo/erp-services/userContext/branches.service";
import CurrentAccountAdjustmentModal from "./components/currentAccountAdjustmentModal";
import {
    formatDate,
    formatMoney,
    mapError,
    resolveCurrentAccountId,
    toIsoDate,
} from "./lib/currentAccountFields";

type PartnerType = "customer" | "supplier";

const CurrentAccountsClient = () => {
    const { token, currentCompany, permissions, isSuperAdmin } = useAuth();

    const [partnerType, setPartnerType] = useState<PartnerType>("customer");
    const [partnerId, setPartnerId] = useState<string | null>(null);
    const [ccId, setCcId] = useState("");
    const [ccResolved, setCcResolved] = useState(false);
    const [resolving, setResolving] = useState(false);

    const [branches, setBranches] = useState<IFBranch[]>([]);
    const [branchId, setBranchId] = useState<string | null>(null);
    const [fromDate, setFromDate] = useState<Date | null>(null);
    const [toDate, setToDate] = useState<Date | null>(null);

    const [balance, setBalance] = useState<IFCurrentAccountBalance | null>(null);
    const [movements, setMovements] = useState<IFCurrentAccountMovement[]>([]);
    const [totalBalance, setTotalBalance] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [adjustOpen, setAdjustOpen] = useState(false);

    const canView = useMemo(() => {
        if (isSuperAdmin) return true;
        return permissions
            ? canDo("view", PERMISSIONS_CONSTANTS.viewAccounting, permissions)
            : false;
    }, [permissions, isSuperAdmin]);

    const canModify = useMemo(() => {
        if (isSuperAdmin) return true;
        return permissions
            ? canDo("modify", PERMISSIONS_CONSTANTS.modifyAccounting, permissions)
            : false;
    }, [permissions, isSuperAdmin]);

    useEffect(() => {
        if (!token || !currentCompany?.id) return;
        branchesService
            .getAll(
                { limit: 200, offset: 0, company_id: currentCompany.id },
                token
            )
            .then((res) => setBranches(res.items || []))
            .catch(() => setBranches([]));
    }, [token, currentCompany?.id]);

    const partnerStore = useMemo(
        () =>
            new CustomStore({
                key: "id",
                load: async (opts: any) => {
                    if (!token || !currentCompany?.id) {
                        return { data: [], totalCount: 0 };
                    }
                    if (partnerType === "customer") {
                        const res = await customersService.getOptions(
                            {
                                q: opts.searchValue,
                                limit: 50,
                                offset: opts.skip || 0,
                                companyId: currentCompany.id,
                            },
                            token
                        );
                        return {
                            data: res.items,
                            totalCount: res.metadata.totalItems,
                        };
                    }
                    const res = await providerService.getOptions(
                        {
                            q: opts.searchValue,
                            limit: 50,
                            offset: opts.skip || 0,
                            companyId: currentCompany.id,
                        },
                        token
                    );
                    return {
                        data: res.items,
                        totalCount: res.metadata.totalItems,
                    };
                },
                byKey: async (key: string) => ({ id: key, label: key }),
            }),
        [token, currentCompany?.id, partnerType]
    );

    const resolvePartnerCc = useCallback(
        async (id: string | null) => {
            setPartnerId(id);
            setCcResolved(false);
            setBalance(null);
            setMovements([]);
            setTotalBalance(null);
            if (!id || !token || !currentCompany?.id) {
                setCcId("");
                return;
            }
            setResolving(true);
            try {
                const partner =
                    partnerType === "customer"
                        ? await customersService.getById(id, token, currentCompany.id)
                        : await providerService.getById(id, token, currentCompany.id);
                const resolved = resolveCurrentAccountId(partner);
                setCcId(resolved || "");
                setCcResolved(Boolean(resolved));
                if (!resolved) {
                    notify(
                        "El partner no trae currentAccountId. Pegá el UUID de la CC si lo conocés.",
                        "warning",
                        4500
                    );
                }
            } catch (error) {
                setCcId("");
                notify(
                    mapError(error, "No se pudo obtener la cuenta corriente del partner"),
                    "error",
                    4000
                );
            } finally {
                setResolving(false);
            }
        },
        [token, currentCompany?.id, partnerType]
    );

    const loadAccount = useCallback(async () => {
        if (!token || !currentCompany?.id || !ccId.trim()) {
            notify("Indicá una cuenta corriente", "warning", 2500);
            return;
        }
        setLoading(true);
        try {
            const [bal, statement] = await Promise.all([
                currentAccountsService.getBalance(
                    ccId.trim(),
                    { branchId: branchId || undefined },
                    token,
                    currentCompany.id
                ),
                currentAccountsService.getStatement(
                    ccId.trim(),
                    {
                        branchId: branchId || undefined,
                        fromDate: toIsoDate(fromDate) || undefined,
                        toDate: toIsoDate(toDate) || undefined,
                        limit: 200,
                        offset: 0,
                    },
                    token,
                    currentCompany.id
                ),
            ]);
            setBalance(bal);
            setMovements(statement.movements || []);
            setTotalBalance(statement.totalBalance ?? bal.balance);
            setCcResolved(true);
        } catch (error) {
            setBalance(null);
            setMovements([]);
            setTotalBalance(null);
            notify(
                mapError(error, "No se pudo cargar saldo / movimientos"),
                "error",
                4000
            );
        } finally {
            setLoading(false);
        }
    }, [token, currentCompany?.id, ccId, branchId, fromDate, toDate]);

    const columns: IGenericDataGridColumn[] = useMemo(
        () => [
            {
                dataField: "date",
                caption: "Fecha",
                width: 110,
                calculateDisplayValue: (row: IFCurrentAccountMovement) =>
                    formatDate(row.date),
            },
            {
                dataField: "description",
                caption: "Descripción",
            },
            {
                dataField: "code",
                caption: "Código",
                width: 110,
                calculateDisplayValue: (row: IFCurrentAccountMovement) =>
                    row.code || "-",
            },
            {
                dataField: "amount",
                caption: "Monto",
                width: 130,
                calculateDisplayValue: (row: IFCurrentAccountMovement) =>
                    formatMoney(row.amount),
            },
            {
                dataField: "branchName",
                caption: "Sucursal",
                width: 140,
                calculateDisplayValue: (row: IFCurrentAccountMovement) =>
                    row.branchName || row.branchCode || "-",
            },
            {
                dataField: "customerName",
                caption: "Cliente",
                width: 140,
                calculateDisplayValue: (row: IFCurrentAccountMovement) =>
                    row.customerName || row.customerCode || "-",
            },
            {
                dataField: "supplierName",
                caption: "Proveedor",
                width: 140,
                calculateDisplayValue: (row: IFCurrentAccountMovement) =>
                    row.supplierName || row.supplierCode || "-",
            },
        ],
        []
    );

    if (permissions && !canView) {
        return (
            <div className="flex items-center justify-center h-full text-sm text-main/60">
                No tenés permiso para ver cuentas corrientes.
            </div>
        );
    }

    return (
        <div className="flex flex-col w-full h-full min-h-0 overflow-hidden gap-2">
            <GenericSectionCard
                className="shrink-0 !border-variant/20 !p-1 !gap-1.5"
                bodyClassName="!p-2 !border-variant/20"
            >
                <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-x-2 gap-y-1.5">
                    <div className="flex flex-col gap-0.5">
                        <label className="text-[11px] text-main/60 leading-tight">Tipo</label>
                        <SelectBox
                            items={[
                                { id: "customer", label: "Cliente" },
                                { id: "supplier", label: "Proveedor" },
                            ]}
                            valueExpr="id"
                            displayExpr="label"
                            value={partnerType}
                            stylingMode="filled"
                            onValueChanged={(e) => {
                                if (!e.event || !e.value) return;
                                setPartnerType(e.value as PartnerType);
                                setPartnerId(null);
                                setCcId("");
                                setCcResolved(false);
                                setBalance(null);
                                setMovements([]);
                                setTotalBalance(null);
                            }}
                            width="100%"
                        />
                    </div>
                    <div className="flex flex-col gap-0.5">
                        <label className="text-[11px] text-main/60 leading-tight">
                            {partnerType === "customer" ? "Cliente" : "Proveedor"}
                        </label>
                        <SelectBox
                            key={partnerType}
                            dataSource={partnerStore}
                            valueExpr="id"
                            displayExpr="label"
                            value={partnerId}
                            searchEnabled
                            showClearButton
                            stylingMode="filled"
                            disabled={resolving}
                            placeholder="Buscar..."
                            dropDownOptions={{
                                wrapperAttr: { class: "popup-menu-container" },
                            }}
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                void resolvePartnerCc(e.value || null);
                            }}
                            width="100%"
                        />
                    </div>
                    <div className="flex flex-col gap-0.5 col-span-2">
                        <label className="text-[11px] text-main/60 leading-tight">
                            CC
                        </label>
                        <TextBox
                            value={ccId}
                            stylingMode="filled"
                            disabled={resolving}
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setCcId(String(e.value ?? ""));
                                setCcResolved(false);
                            }}
                            placeholder="UUID cuenta corriente"
                        />
                    </div>
                    <div className="flex flex-col gap-0.5">
                        <label className="text-[11px] text-main/60 leading-tight">Sucursal</label>
                        <SelectBox
                            dataSource={branches}
                            valueExpr="id"
                            displayExpr={(b: IFBranch) =>
                                b ? `${b.code} · ${b.name}` : ""
                            }
                            value={branchId}
                            searchEnabled
                            showClearButton
                            stylingMode="filled"
                            placeholder="Todas"
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setBranchId(e.value || null);
                            }}
                            width="100%"
                        />
                    </div>
                    <div className="flex flex-col gap-0.5">
                        <label className="text-[11px] text-main/60 leading-tight">Desde</label>
                        <DateBox
                            value={fromDate ?? undefined}
                            type="date"
                            displayFormat="dd/MM/yyyy"
                            stylingMode="filled"
                            showClearButton
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setFromDate(e.value ? (e.value as Date) : null);
                            }}
                            width="100%"
                        />
                    </div>
                    <div className="flex flex-col gap-0.5">
                        <label className="text-[11px] text-main/60 leading-tight">Hasta</label>
                        <DateBox
                            value={toDate ?? undefined}
                            type="date"
                            displayFormat="dd/MM/yyyy"
                            stylingMode="filled"
                            showClearButton
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setToDate(e.value ? (e.value as Date) : null);
                            }}
                            width="100%"
                        />
                    </div>
                    <div className="flex items-end gap-1.5">
                        <Button
                            text={loading ? "…" : "Consultar"}
                            type="default"
                            stylingMode="contained"
                            disabled={loading || !ccId.trim()}
                            onClick={() => void loadAccount()}
                            className="!bg-focus-300 !text-variant"
                        />
                        <Button
                            text="Ajuste"
                            stylingMode="outlined"
                            disabled={!canModify || !ccId.trim() || !ccResolved}
                            onClick={() => setAdjustOpen(true)}
                        />
                    </div>
                </div>
            </GenericSectionCard>

            <div className="grid grid-cols-3 gap-1.5 shrink-0">
                <div className="rounded-dx border border-variant/15 bg-primary-0/60 px-2 py-1.5">
                    <div className="text-[10px] uppercase tracking-wide text-main/45 leading-none mb-0.5">
                        Saldo
                    </div>
                    <div className="text-sm font-medium text-main/90 tabular-nums leading-tight">
                        {balance ? formatMoney(balance.balance) : "..."}
                    </div>
                </div>
                <div className="rounded-dx border border-variant/15 bg-primary-0/60 px-2 py-1.5">
                    <div className="text-[10px] uppercase tracking-wide text-main/45 leading-none mb-0.5">
                        Acumulado
                    </div>
                    <div className="text-sm font-medium text-main/90 tabular-nums leading-tight">
                        {totalBalance != null ? formatMoney(totalBalance) : "..."}
                    </div>
                </div>
                <div className="rounded-dx border border-variant/15 bg-primary-0/60 px-2 py-1.5">
                    <div className="text-[10px] uppercase tracking-wide text-main/45 leading-none mb-0.5">
                        Movimientos
                    </div>
                    <div className="text-sm font-medium text-main/90 tabular-nums leading-tight">
                        {balance || movements.length ? movements.length : "..."}
                    </div>
                </div>
            </div>

            <div className="flex-1 min-h-0 flex flex-col">
                <GenericDataGrid
                    dataSource={movements}
                    gridId="current-accounts-movements-grid"
                    keyExpr="id"
                    columns={columns}
                    showBorders
                    rowAlternationEnabled
                    hoverStateEnabled
                    filterRow
                    headerFilter
                    paging={{ pageSize: 50 }}
                    noDataText={
                        ccId.trim()
                            ? loading
                                ? "Cargando..."
                                : "Sin movimientos para los filtros"
                            : "Consultá una cuenta corriente"
                    }
                />
            </div>

            {adjustOpen && ccId.trim() && (
                <CurrentAccountAdjustmentModal
                    isOpen={adjustOpen}
                    ccId={ccId.trim()}
                    branches={branches}
                    defaultBranchId={branchId}
                    partnerType={partnerType}
                    partnerId={partnerId}
                    onClose={() => setAdjustOpen(false)}
                    onSuccess={() => void loadAccount()}
                />
            )}
        </div>
    );
};

export default CurrentAccountsClient;
