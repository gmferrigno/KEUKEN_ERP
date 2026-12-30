"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Popup, Position, ToolbarItem } from "devextreme-react/popup";
import { TextBox } from "devextreme-react/text-box";
import { NumberBox } from "devextreme-react/number-box";
import { DateBox } from "devextreme-react/date-box";
import { Button, SelectBox } from "@repo/devextreme";
import { GenericSectionCard } from "@repo/custom-components";
import notify from "devextreme/ui/notify";
import CustomStore from "devextreme/data/custom_store";
import ItemOptionsSelect from "@repo/domain-ui/products/shared/components/ItemOptionsSelect";
import { useAuth } from "@/contexts/AuthContext";
import { ApiError } from "@repo/erp-api-client";
import {
    IFPurchaseOrderCreate,
    IFPurchaseOrderLineWrite,
    IFPurchaseOrderUpdate,
} from "@repo/api-contracts/erp";
import { purchaseOrdersService } from "@repo/erp-services/procurement/purchaseOrders.service";
import { providerService } from "@repo/erp-services/location_services/provider.service";
import { warehouseService } from "@repo/erp-services/warehouse/warehouse.service";
import { currenciesService } from "@repo/erp-services/payments_services/currencies.service";
import { branchesService } from "@repo/erp-services/userContext/branches.service";
import {
    asNumber,
    asString,
    extractLines,
    extractOrderId,
    getOrderId,
    pickField,
} from "../lib/poFields";

type LineDraft = {
    key: string;
    itemId: string;
    itemLabel?: string;
    productUomQty: number | null;
    priceUnit: number | null;
};

interface Props {
    isOpen: boolean;
    mode: "create" | "edit";
    order?: Record<string, unknown> | null;
    onClose: () => void;
    onHidden?: () => void;
    onSuccess: (createdId?: string | null) => void;
}

const emptyLine = (): LineDraft => ({
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    itemId: "",
    productUomQty: 1,
    priceUnit: null,
});

const mapError = (error: unknown, fallback: string) => {
    if (error instanceof ApiError && error.message) return error.message;
    if (error instanceof Error && error.message) return error.message;
    return fallback;
};

export default function PurchaseOrderFormModal({
    isOpen,
    mode,
    order,
    onClose,
    onHidden,
    onSuccess,
}: Props) {
    const { token, currentCompany } = useAuth();
    const [loading, setLoading] = useState(false);
    const [supplierId, setSupplierId] = useState("");
    const [currencyId, setCurrencyId] = useState("");
    const [warehouseId, setWarehouseId] = useState<string | null>(null);
    const [branchId, setBranchId] = useState<string | null>(null);
    const [supplierOrderRef, setSupplierOrderRef] = useState("");
    const [dateOrder, setDateOrder] = useState<Date | null>(null);
    const [lines, setLines] = useState<LineDraft[]>([emptyLine()]);

    const resetFromOrder = useCallback(() => {
        if (mode === "edit" && order) {
            setSupplierId(asString(pickField(order, "supplier_id", "supplierId"), ""));
            setCurrencyId(asString(pickField(order, "currency_id", "currencyId"), ""));
            setWarehouseId(
                asString(pickField(order, "warehouse_id", "warehouseId"), "") || null
            );
            setBranchId(asString(pickField(order, "branch_id", "branchId"), "") || null);
            setSupplierOrderRef(
                asString(pickField(order, "supplier_order_ref", "supplierOrderRef"), "")
            );
            const rawDate = pickField(order, "date_order", "dateOrder");
            setDateOrder(rawDate ? new Date(String(rawDate)) : null);
            const existing = extractLines(order).map((line) => ({
                key: asString(pickField(line, "id"), emptyLine().key),
                itemId: asString(pickField(line, "item_id", "itemId"), ""),
                itemLabel: asString(
                    pickField(line, "item_name", "itemName", "name", "item_sku", "itemSku"),
                    ""
                ),
                productUomQty: asNumber(
                    pickField(line, "product_uom_qty", "productUomQty", "qty")
                ),
                priceUnit: asNumber(pickField(line, "price_unit", "priceUnit")),
            }));
            setLines(existing.length ? existing : [emptyLine()]);
            return;
        }
        setSupplierId("");
        setCurrencyId("");
        setWarehouseId(null);
        setBranchId(null);
        setSupplierOrderRef("");
        setDateOrder(new Date());
        setLines([emptyLine()]);
    }, [mode, order]);

    useEffect(() => {
        if (!isOpen) return;
        resetFromOrder();
    }, [isOpen, resetFromOrder]);

    const suppliersStore = useMemo(
        () =>
            new CustomStore({
                key: "id",
                load: async (opts: any) => {
                    if (!token || !currentCompany?.id) return { data: [], totalCount: 0 };
                    const res = await providerService.getOptions(
                        {
                            q: opts.searchValue,
                            limit: 50,
                            offset: opts.skip || 0,
                            companyId: currentCompany.id,
                        },
                        token
                    );
                    return { data: res.items, totalCount: res.metadata.totalItems };
                },
                byKey: async (key: string) => ({ id: key, label: key }),
            }),
        [token, currentCompany?.id]
    );

    const currenciesStore = useMemo(
        () =>
            new CustomStore({
                key: "id",
                load: async () => {
                    if (!token) return [];
                    const res = await currenciesService.getAll(token);
                    return res.items || [];
                },
                byKey: async (key: string) => ({ id: key }),
            }),
        [token]
    );

    const warehousesStore = useMemo(
        () =>
            new CustomStore({
                key: "id",
                load: async () => {
                    if (!token || !currentCompany?.id) return [];
                    const res = await warehouseService.getAll(token, currentCompany.id);
                    return (res as any).items || res || [];
                },
                byKey: async (key: string) => ({ id: key }),
            }),
        [token, currentCompany?.id]
    );

    const branchesStore = useMemo(
        () =>
            new CustomStore({
                key: "id",
                load: async () => {
                    if (!token || !currentCompany?.id) return [];
                    const res = await branchesService.getAll(
                        { company_id: currentCompany.id, limit: 200 },
                        token
                    );
                    return res.items || [];
                },
                byKey: async (key: string) => ({ id: key }),
            }),
        [token, currentCompany?.id]
    );

    const updateLine = (key: string, patch: Partial<LineDraft>) => {
        setLines((prev) => prev.map((line) => (line.key === key ? { ...line, ...patch } : line)));
    };

    const removeLine = (key: string) => {
        setLines((prev) => (prev.length <= 1 ? prev : prev.filter((line) => line.key !== key)));
    };

    const toWriteLines = (): IFPurchaseOrderLineWrite[] | null => {
        const write: IFPurchaseOrderLineWrite[] = [];
        for (const line of lines) {
            if (!line.itemId.trim()) {
                notify("Cada línea necesita un ítem", "warning", 3000);
                return null;
            }
            if (line.productUomQty == null || line.productUomQty <= 0) {
                notify("Cada línea necesita cantidad mayor a 0", "warning", 3000);
                return null;
            }
            if (line.priceUnit == null || line.priceUnit < 0) {
                notify("Cada línea necesita precio unitario", "warning", 3000);
                return null;
            }
            write.push({
                itemId: line.itemId.trim(),
                productUomQty: line.productUomQty,
                priceUnit: line.priceUnit,
            });
        }
        if (!write.length) {
            notify("Agregá al menos una línea", "warning", 3000);
            return null;
        }
        return write;
    };

    const handleSubmit = async () => {
        if (!token || !currentCompany?.id) return;
        if (!supplierId) {
            notify("Seleccioná un proveedor", "warning", 2500);
            return;
        }
        if (!currencyId) {
            notify("Seleccioná una moneda", "warning", 2500);
            return;
        }
        const writeLines = toWriteLines();
        if (!writeLines) return;

        setLoading(true);
        try {
            if (mode === "create") {
                const payload: IFPurchaseOrderCreate = {
                    companyId: currentCompany.id,
                    supplierId,
                    currencyId,
                    warehouseId: warehouseId || null,
                    branchId: branchId || null,
                    supplierOrderRef: supplierOrderRef.trim() || null,
                    dateOrder: dateOrder ? dateOrder.toISOString() : null,
                    lines: writeLines,
                };
                const created = await purchaseOrdersService.create(payload, token);
                notify("Orden de compra creada", "success", 2500);
                onSuccess(extractOrderId(created));
                onClose();
            } else {
                const orderId = getOrderId(order);
                if (!orderId) {
                    notify("No se pudo identificar la orden", "error", 3000);
                    return;
                }
                const payload: IFPurchaseOrderUpdate = {
                    supplierOrderRef: supplierOrderRef.trim() || null,
                    dateOrder: dateOrder ? dateOrder.toISOString() : null,
                    warehouseId: warehouseId || null,
                    branchId: branchId || null,
                    currencyId: currencyId || null,
                    lines: writeLines,
                };
                await purchaseOrdersService.update(orderId, payload, token, currentCompany.id);
                notify("Orden de compra actualizada", "success", 2500);
                onSuccess(orderId);
                onClose();
            }
        } catch (error) {
            notify(
                mapError(
                    error,
                    mode === "create"
                        ? "No se pudo crear la orden"
                        : "No se pudo actualizar la orden"
                ),
                "error",
                4000
            );
        } finally {
            setLoading(false);
        }
    };

    const title =
        mode === "create"
            ? "Nueva orden de compra"
            : `Editar OC ${asString(pickField(order, "name"), getOrderId(order).slice(0, 8) || "")}`;

    return (
        <Popup
            visible={isOpen}
            onHiding={onClose}
            onHidden={onHidden}
            dragEnabled={false}
            hideOnOutsideClick={!loading}
            showCloseButton={!loading}
            showTitle
            title={title}
            width={820}
            height="auto"
            maxHeight="92vh"
            className="custom-popup"
            deferRendering={false}
            onShown={(e) => e.component.repaint()}
        >
            <Position at="center" my="center" />
            <div className="flex flex-col gap-3 p-4 text-main max-h-[75vh] overflow-auto">
                <GenericSectionCard
                    title="Cabecera"
                    className="shrink-0 !border-variant/20"
                    bodyClassName="grid grid-cols-1 md:grid-cols-2 gap-2 !border-variant/20"
                >
                    <div className="flex flex-col gap-1">
                        <label className="text-xs text-main/60">Proveedor *</label>
                        <SelectBox
                            dataSource={suppliersStore}
                            valueExpr="id"
                            displayExpr="label"
                            value={supplierId || null}
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setSupplierId(String(e.value || ""));
                            }}
                            searchEnabled
                            stylingMode="filled"
                            disabled={mode === "edit" || loading}
                            dropDownOptions={{ wrapperAttr: { class: "popup-menu-container" } }}
                        />
                    </div>
                    <div className="flex flex-col gap-1">
                        <label className="text-xs text-main/60">Moneda *</label>
                        <SelectBox
                            dataSource={currenciesStore}
                            valueExpr="id"
                            displayExpr={(item: any) =>
                                item
                                    ? `${item.isoCode || ""} · ${item.name || item.id}`
                                    : ""
                            }
                            value={currencyId || null}
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setCurrencyId(String(e.value || ""));
                            }}
                            searchEnabled
                            stylingMode="filled"
                            disabled={loading}
                            dropDownOptions={{ wrapperAttr: { class: "popup-menu-container" } }}
                        />
                    </div>
                    <div className="flex flex-col gap-1">
                        <label className="text-xs text-main/60">Depósito</label>
                        <SelectBox
                            dataSource={warehousesStore}
                            valueExpr="id"
                            displayExpr="name"
                            value={warehouseId}
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setWarehouseId(e.value ? String(e.value) : null);
                            }}
                            searchEnabled
                            showClearButton
                            stylingMode="filled"
                            disabled={loading}
                            dropDownOptions={{ wrapperAttr: { class: "popup-menu-container" } }}
                        />
                    </div>
                    <div className="flex flex-col gap-1">
                        <label className="text-xs text-main/60">Sucursal</label>
                        <SelectBox
                            dataSource={branchesStore}
                            valueExpr="id"
                            displayExpr="name"
                            value={branchId}
                            onValueChanged={(e) => {
                                if (!e.event) return;
                                setBranchId(e.value ? String(e.value) : null);
                            }}
                            searchEnabled
                            showClearButton
                            stylingMode="filled"
                            disabled={loading}
                            dropDownOptions={{ wrapperAttr: { class: "popup-menu-container" } }}
                        />
                    </div>
                    <div className="flex flex-col gap-1">
                        <label className="text-xs text-main/60">Ref. proveedor</label>
                        <TextBox
                            value={supplierOrderRef}
                            onValueChanged={(e) => setSupplierOrderRef(String(e.value ?? ""))}
                            stylingMode="filled"
                            disabled={loading}
                        />
                    </div>
                    <div className="flex flex-col gap-1">
                        <label className="text-xs text-main/60">Fecha</label>
                        <DateBox
                            value={dateOrder ?? undefined}
                            onValueChanged={(e) =>
                                setDateOrder(e.value ? new Date(e.value) : null)
                            }
                            type="datetime"
                            stylingMode="filled"
                            disabled={loading}
                        />
                    </div>
                </GenericSectionCard>

                <GenericSectionCard
                    title="Líneas"
                    className="shrink-0 !border-variant/20"
                    bodyClassName="flex flex-col gap-2 !border-variant/20"
                    headerRight={
                        <Button
                            text="Agregar línea"
                            icon="plus"
                            stylingMode="outlined"
                            disabled={loading}
                            onClick={() => setLines((prev) => [...prev, emptyLine()])}
                        />
                    }
                >
                    {lines.map((line, idx) => (
                        <div
                            key={line.key}
                            className="grid grid-cols-1 md:grid-cols-[minmax(0,1.4fr)_7rem_8rem_2.5rem] gap-2 items-end pb-1 last:border-0"
                        >
                            <div className="flex flex-col gap-1 min-w-0">
                                <label className="text-xs text-main/60">
                                    Artículo
                                </label>
                                <ItemOptionsSelect
                                    token={token}
                                    companyId={currentCompany?.id}
                                    value={line.itemId || null}
                                    selectedLabel={line.itemLabel}
                                    onValueChanged={(e) => {
                                        if (!e.event) return;
                                        updateLine(line.key, {
                                            itemId: e.value ? String(e.value) : "",
                                        });
                                    }}
                                    stylingMode="filled"
                                    disabled={loading}
                                    dropDownOptions={{
                                        wrapperAttr: { class: "popup-menu-container" },
                                    }}
                                    width="100%"
                                />
                            </div>
                            <div className="flex flex-col gap-1">
                                <label className="text-xs text-main/60">Cantidad *</label>
                                <NumberBox
                                    value={line.productUomQty ?? undefined}
                                    onValueChanged={(e) =>
                                        updateLine(line.key, {
                                            productUomQty:
                                                e.value == null ? null : Number(e.value),
                                        })
                                    }
                                    min={0}
                                    stylingMode="filled"
                                    disabled={loading}
                                />
                            </div>
                            <div className="flex flex-col gap-1">
                                <label className="text-xs text-main/60">Precio *</label>
                                <NumberBox
                                    value={line.priceUnit ?? undefined}
                                    onValueChanged={(e) =>
                                        updateLine(line.key, {
                                            priceUnit: e.value == null ? null : Number(e.value),
                                        })
                                    }
                                    min={0}
                                    format="#,##0.00"
                                    stylingMode="filled"
                                    disabled={loading}
                                />
                            </div>
                            <Button
                                icon="trash"
                                stylingMode="text"
                                hint="Quitar línea"
                                disabled={loading || lines.length <= 1}
                                onClick={() => removeLine(line.key)}
                            />
                        </div>
                    ))}
                    <p className="text-xs text-main/55">
                        Al guardar, las líneas reemplazan por completo el detalle de la OC.
                    </p>
                </GenericSectionCard>
            </div>

            <ToolbarItem
                widget="dxButton"
                toolbar="bottom"
                location="after"
                options={{ text: "Cancelar", onClick: onClose, disabled: loading }}
            />
            <ToolbarItem toolbar="bottom" location="after">
                <Button
                    text={
                        loading
                            ? "Guardando…"
                            : mode === "create"
                              ? "Crear borrador"
                              : "Guardar cambios"
                    }
                    type="default"
                    stylingMode="contained"
                    onClick={handleSubmit}
                    disabled={loading}
                    className="!bg-focus-300 shadow-lg shadow-black/20 !text-variant !rounded-dx"
                />
            </ToolbarItem>
        </Popup>
    );
}
