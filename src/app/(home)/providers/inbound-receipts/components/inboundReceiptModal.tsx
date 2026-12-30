"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Popup, Position, ToolbarItem } from "devextreme-react/popup";
import Form, { SimpleItem } from "devextreme-react/form";
import { RequiredRule } from "devextreme-react/validator";
import { Button, FormSectionCard } from "@repo/devextreme";
import { GenericCardSkeleton } from "@repo/custom-components";
import notify from "devextreme/ui/notify";
import CustomStore from "devextreme/data/custom_store";
import { useAuth } from "@/contexts/AuthContext";
import { inboundReceiptsService } from "@repo/erp-services/procurement/inboundReceipts.service";
import { purchaseOrdersService } from "@repo/erp-services/procurement/purchaseOrders.service";
import { providerService } from "@repo/erp-services/location_services/provider.service";
import { warehouseService } from "@repo/erp-services/warehouse/warehouse.service";
import { locationService } from "@repo/erp-services/warehouse/locations.service";
import { ApiError } from "@repo/erp-api-client";
import { IFInboundReceiptLineCreate } from "@repo/api-contracts/erp";

interface Props {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
    onHidden?: () => void;
}

const LABELS = {
    supplierId: { text: "Proveedor" },
    warehouseId: { text: "Depósito" },
    locationDestId: { text: "Ubicación destino" },
    purchaseOrderId: { text: "Orden de compra" },
    notes: { text: "Notas" },
    linesJson: { text: "Líneas (JSON)" },
};

const emptyLine = (): IFInboundReceiptLineCreate => ({
    itemId: "",
    productUomQty: 1,
});

const emptyForm = () => ({
    supplierId: "",
    warehouseId: "",
    locationDestId: "",
    purchaseOrderId: "",
    notes: "",
    lines: [emptyLine()] as IFInboundReceiptLineCreate[],
    linesJson: JSON.stringify([emptyLine()], null, 2),
});

const mapError = (error: unknown, fallback: string) => {
    if (error instanceof ApiError && error.message) return error.message;
    if (error instanceof Error && error.message) return error.message;
    return fallback;
};

export default function InboundReceiptModal({
    isOpen,
    onClose,
    onSuccess,
    onHidden,
}: Props) {
    const { token, currentCompany } = useAuth();
    const formRef = useRef<any>(null);
    const locationEditorRef = useRef<any>(null);
    const poEditorRef = useRef<any>(null);
    const locationsCache = useRef<any[]>([]);
    const poCache = useRef<Array<{ id: string; label: string }>>([]);
    const [loading, setLoading] = useState(false);
    const [isHydrated, setIsHydrated] = useState(false);
    const [formData, setFormData] = useState(emptyForm);

    const buildLocationsStore = useCallback(
        (warehouseId?: string) =>
            new CustomStore({
                key: "id",
                load: async (opts: any) => {
                    if (!token || !warehouseId) return { data: [], totalCount: 0 };
                    try {
                        const res = await locationService.getOptions(
                            {
                                q: opts.searchValue,
                                warehouseId,
                                limit: opts.take || 50,
                                offset: opts.skip || 0,
                            },
                            token
                        );
                        res.items.forEach((item) => {
                            if (!locationsCache.current.find((i) => i.id === item.id)) {
                                locationsCache.current.push(item);
                            }
                        });
                        return { data: res.items, totalCount: res.metadata.totalItems };
                    } catch {
                        return { data: [], totalCount: 0 };
                    }
                },
                byKey: async (key: string) => {
                    if (!key) return null;
                    const found = locationsCache.current.find((i) => i.id === key);
                    return found || { id: key, label: key };
                },
            }),
        [token]
    );

    /** OC en estado purchase del proveedor elegido (sin tipear UUID). */
    const buildPoStore = useCallback(
        (supplierId?: string) =>
            new CustomStore({
                key: "id",
                load: async () => {
                    if (!token || !currentCompany?.id || !supplierId) {
                        return { data: [], totalCount: 0 };
                    }
                    try {
                        const res = await purchaseOrdersService.getAll(
                            {
                                supplierId,
                                state: "purchase",
                                limit: 100,
                                offset: 0,
                            },
                            token,
                            currentCompany.id
                        );
                        const items = (res.items || [])
                            .map((row) => {
                                const id = String(row.id ?? row.order_id ?? "");
                                const name = String(
                                    row.name ??
                                        row.supplier_order_ref ??
                                        row.supplierOrderRef ??
                                        id
                                );
                                const label =
                                    name && name !== id
                                        ? `${name} · ${id.slice(0, 8)}`
                                        : id;
                                const option = { id, label };
                                if (id && !poCache.current.find((p) => p.id === id)) {
                                    poCache.current.push(option);
                                }
                                return option;
                            })
                            .filter((o) => o.id);
                        return { data: items, totalCount: items.length };
                    } catch {
                        return { data: [], totalCount: 0 };
                    }
                },
                byKey: async (key: string) => {
                    if (!key) return null;
                    return (
                        poCache.current.find((p) => p.id === key) || {
                            id: key,
                            label: key,
                        }
                    );
                },
            }),
        [token, currentCompany?.id]
    );

    const suppliersStore = useMemo(
        () =>
            new CustomStore({
                key: "id",
                load: async (opts: any) => {
                    if (!token || !currentCompany?.id) {
                        return { data: [], totalCount: 0 };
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
                    return { data: res.items, totalCount: res.metadata.totalItems };
                },
                byKey: async (key) => ({ id: key }),
            }),
        [token, currentCompany?.id]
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
                byKey: async (key) => ({ id: key }),
            }),
        [token, currentCompany?.id]
    );

    useEffect(() => {
        if (!isOpen) {
            setIsHydrated(false);
            return;
        }

        const next = emptyForm();
        locationsCache.current = [];
        poCache.current = [];
        setFormData(next);
        setIsHydrated(true);

        const frame = requestAnimationFrame(() => {
            const form = formRef.current?.instance?.();
            if (!form) return;
            form.reset?.({ ...next });
            locationEditorRef.current?.option({
                dataSource: buildLocationsStore(undefined),
                disabled: true,
            });
            poEditorRef.current?.option({
                dataSource: buildPoStore(undefined),
                disabled: true,
            });
            form.updateDimensions?.();
        });

        return () => cancelAnimationFrame(frame);
    }, [isOpen, buildLocationsStore, buildPoStore]);

    const handlePopupHidden = useCallback(() => {
        setFormData(emptyForm());
        setIsHydrated(false);
        locationsCache.current = [];
        poCache.current = [];
        formRef.current?.instance()?.resetValues?.();
        onHidden?.();
    }, [onHidden]);

    const getFormData = useCallback(() => {
        return (
            formRef.current?.instance?.()?.option?.("formData") || formData
        ) as ReturnType<typeof emptyForm>;
    }, [formData]);

    const loadOpenQuantities = useCallback(async () => {
        const data = getFormData();
        const poId = String(data.purchaseOrderId || "").trim();
        if (!token || !currentCompany?.id || !poId) {
            notify("Elegí una orden de compra", "warning", 2500);
            return;
        }
        try {
            const qty = await inboundReceiptsService.getPoOpenQuantities(
                poId,
                token,
                currentCompany.id
            );
            if (!qty.length) {
                notify("La OC no tiene cantidades abiertas", "warning", 3000);
                return;
            }
            const lines = qty.map((q) => ({
                itemId: q.itemId || "",
                purchaseOrderLineId: q.purchaseOrderLineId,
                productUomQty: q.qtyOpen ?? 0,
            }));
            data.lines = lines;
            data.linesJson = JSON.stringify(lines, null, 2);
            const form = formRef.current?.instance?.();
            form?.updateData?.("lines", lines);
            form?.updateData?.("linesJson", data.linesJson);
            notify(`Se cargaron ${qty.length} líneas abiertas`, "success", 2500);
        } catch (error) {
            notify(mapError(error, "No se pudieron cargar cantidades abiertas"), "error", 3500);
        }
    }, [token, currentCompany?.id, getFormData]);

    const handleSubmit = async () => {
        if (!token || !currentCompany?.id || loading) return;
        const validation = formRef.current?.instance?.()?.validate?.();
        if (validation && !validation.isValid) {
            notify("Completá los campos requeridos", "warning", 3000);
            return;
        }

        const data = getFormData();
        let lines = data.lines || [];
        try {
            const parsed = JSON.parse(String(data.linesJson || "[]"));
            if (Array.isArray(parsed)) lines = parsed;
        } catch {
            notify("JSON de líneas inválido", "warning", 2500);
            return;
        }

        const hasPo = Boolean(String(data.purchaseOrderId || "").trim());
        for (const line of lines) {
            if (!line.itemId || !line.productUomQty) {
                notify("Cada línea necesita ítem y cantidad", "warning", 3000);
                return;
            }
            if (hasPo && !line.purchaseOrderLineId) {
                notify("Con OC, cada línea necesita purchaseOrderLineId", "warning", 3500);
                return;
            }
            if (!hasPo && (line.unitCost == null || !line.currencyId)) {
                notify("Sin OC, cada línea necesita unitCost y currencyId", "warning", 3500);
                return;
            }
        }

        setLoading(true);
        try {
            await inboundReceiptsService.create(
                {
                    companyId: currentCompany.id,
                    supplierId: data.supplierId,
                    warehouseId: data.warehouseId,
                    locationDestId: data.locationDestId,
                    purchaseOrderId: String(data.purchaseOrderId || "").trim() || undefined,
                    notes: data.notes || null,
                    lines,
                },
                token
            );
            notify("Recepción creada en borrador", "success", 2500);
            onSuccess();
            onClose();
        } catch (error) {
            notify(mapError(error, "No se pudo crear la recepción"), "error", 4000);
        } finally {
            setLoading(false);
        }
    };

    const supplierEditorOptions = useMemo(
        () => ({
            dataSource: suppliersStore,
            valueExpr: "id",
            displayExpr: "label",
            searchEnabled: true,
            stylingMode: "filled" as const,
            dropDownOptions: { wrapperAttr: { class: "popup-menu-container" } },
            onValueChanged: (e: any) => {
                if (!e.event || e.value === e.previousValue) return;
                const form = formRef.current?.instance?.();
                form?.updateData("purchaseOrderId", "");
                poCache.current = [];
                const poEditor = poEditorRef.current;
                if (!poEditor) return;
                if (!e.value) {
                    poEditor.option({
                        dataSource: [],
                        disabled: true,
                        placeholder: "Elegí proveedor primero",
                    });
                    return;
                }
                poEditor.option({
                    dataSource: buildPoStore(e.value),
                    disabled: false,
                    placeholder: "OC en estado purchase…",
                });
            },
        }),
        [suppliersStore, buildPoStore]
    );

    const warehouseEditorOptions = useMemo(
        () => ({
            dataSource: warehousesStore,
            valueExpr: "id",
            displayExpr: "name",
            searchEnabled: true,
            stylingMode: "filled" as const,
            dropDownOptions: { wrapperAttr: { class: "popup-menu-container" } },
            onValueChanged: (e: any) => {
                if (!e.event || e.value === e.previousValue) return;
                const form = formRef.current?.instance?.();
                form?.updateData("locationDestId", "");
                locationsCache.current = [];
                const locEditor = locationEditorRef.current;
                if (!locEditor) return;
                if (!e.value) {
                    locEditor.option({
                        dataSource: [],
                        disabled: true,
                        placeholder: "Elegí depósito primero",
                    });
                    return;
                }
                locEditor.option({
                    dataSource: buildLocationsStore(e.value),
                    disabled: false,
                    placeholder: "Buscar ubicación…",
                });
            },
        }),
        [warehousesStore, buildLocationsStore]
    );

    const locationEditorOptions = useMemo(
        () => ({
            dataSource: [],
            valueExpr: "id",
            displayExpr: "label",
            searchEnabled: true,
            disabled: true,
            stylingMode: "filled" as const,
            placeholder: "Elegí depósito primero",
            dropDownOptions: { wrapperAttr: { class: "popup-menu-container" } },
            onInitialized: (e: any) => {
                locationEditorRef.current = e.component;
                const warehouseId = formRef.current
                    ?.instance?.()
                    ?.option?.("formData")?.warehouseId;
                if (warehouseId) {
                    e.component.option({
                        dataSource: buildLocationsStore(warehouseId),
                        disabled: false,
                        placeholder: "Buscar ubicación…",
                    });
                }
            },
        }),
        [buildLocationsStore]
    );

    const poEditorOptions = useMemo(
        () => ({
            dataSource: [],
            valueExpr: "id",
            displayExpr: "label",
            searchEnabled: true,
            showClearButton: true,
            disabled: true,
            stylingMode: "filled" as const,
            placeholder: "Elegí proveedor primero",
            dropDownOptions: { wrapperAttr: { class: "popup-menu-container" } },
            onInitialized: (e: any) => {
                poEditorRef.current = e.component;
                const supplierId = formRef.current
                    ?.instance?.()
                    ?.option?.("formData")?.supplierId;
                if (supplierId) {
                    e.component.option({
                        dataSource: buildPoStore(supplierId),
                        disabled: false,
                        placeholder: "OC en estado purchase…",
                    });
                }
            },
        }),
        [buildPoStore]
    );

    const linesEditorOptions = useMemo(
        () => ({
            height: 180,
            stylingMode: "filled" as const,
            valueChangeEvent: "change",
            onFocusOut: (e: any) => {
                try {
                    const parsed = JSON.parse(e.component.option("value") || "[]");
                    if (!Array.isArray(parsed)) return;
                    const data = formRef.current?.instance?.()?.option?.("formData");
                    if (data) {
                        data.lines = parsed;
                        data.linesJson = e.component.option("value");
                    }
                } catch {
                    notify("JSON de líneas inválido", "warning", 2500);
                }
            },
        }),
        []
    );

    const renderTitle = () => (
        <div className="w-full flex flex-col gap-0.5 min-w-0">
            <span className="font-semibold text-base truncate">
                Nueva recepción de entrada
            </span>
            <span className="text-[11px] text-main/60 truncate">
                Borrador · opcionalmente desde OC
            </span>
        </div>
    );

    return (
        <Popup
            visible={isOpen}
            onHiding={onClose}
            onHidden={handlePopupHidden}
            dragEnabled={false}
            hideOnOutsideClick={!loading}
            showCloseButton={!loading}
            showTitle
            titleRender={renderTitle}
            width={720}
            height="auto"
            maxHeight="90vh"
            className="custom-popup"
            deferRendering={false}
            onShown={(e) => {
                e.component.repaint();
                formRef.current?.instance?.()?.updateDimensions?.();
            }}
        >
            <Position at="center" my="center" />
            <div className="flex flex-col gap-3 p-2 max-h-[calc(90vh-6rem)] overflow-y-auto custom-scrollbar text-main">
                {!isHydrated ? (
                    <>
                        <GenericCardSkeleton
                            title="Cabecera"
                            rows={3}
                            className="!border-variant/20"
                            bodyClassName="!border-variant/20"
                        />
                        <GenericCardSkeleton
                            title="Líneas"
                            rows={2}
                            className="!border-variant/20"
                            bodyClassName="!border-variant/20"
                        />
                    </>
                ) : (
                    <Form
                        ref={formRef}
                        formData={formData}
                        labelLocation="top"
                        showValidationSummary
                        colCount={1}
                    >
                        <FormSectionCard title="Cabecera" colSpan={1} bodyColCount={2}>
                            <SimpleItem
                                dataField="supplierId"
                                label={LABELS.supplierId}
                                isRequired
                                editorType="dxSelectBox"
                                editorOptions={supplierEditorOptions}
                            >
                                <RequiredRule message="El proveedor es obligatorio" />
                            </SimpleItem>
                            <SimpleItem
                                dataField="warehouseId"
                                label={LABELS.warehouseId}
                                isRequired
                                editorType="dxSelectBox"
                                editorOptions={warehouseEditorOptions}
                            >
                                <RequiredRule message="El depósito es obligatorio" />
                            </SimpleItem>
                            <SimpleItem
                                dataField="locationDestId"
                                label={LABELS.locationDestId}
                                isRequired
                                editorType="dxSelectBox"
                                editorOptions={locationEditorOptions}
                            >
                                <RequiredRule message="La ubicación es obligatoria" />
                            </SimpleItem>
                            <SimpleItem
                                dataField="purchaseOrderId"
                                label={LABELS.purchaseOrderId}
                                editorType="dxSelectBox"
                                editorOptions={poEditorOptions}
                            />
                            <SimpleItem
                                dataField="notes"
                                label={LABELS.notes}
                                colSpan={2}
                                editorType="dxTextArea"
                                editorOptions={{ stylingMode: "filled" }}
                            />
                        </FormSectionCard>

                        <FormSectionCard title="Líneas" colSpan={1} bodyColCount={1} spaced>
                            <SimpleItem
                                dataField="linesJson"
                                label={LABELS.linesJson}
                                editorType="dxTextArea"
                                editorOptions={linesEditorOptions}
                            />
                            <SimpleItem
                                itemType="simple"
                                label={{ visible: false }}
                                render={() => (
                                    <div className="flex justify-start pb-1">
                                        <Button
                                            text="Cargar líneas abiertas de la OC"
                                            type="default"
                                            stylingMode="contained"
                                            onClick={() => void loadOpenQuantities()}
                                        />
                                    </div>
                                )}
                            />
                        </FormSectionCard>
                    </Form>
                )}
            </div>

            <ToolbarItem toolbar="bottom" location="after">
                <Button
                    text="Cancelar"
                    onClick={onClose}
                    disabled={loading || !isHydrated}
                    stylingMode="text"
                    className="!rounded-dx !bg-main/10"
                />
            </ToolbarItem>
            <ToolbarItem toolbar="bottom" location="after">
                <Button
                    text={loading ? "Guardando…" : "Crear borrador"}
                    type="default"
                    stylingMode="contained"
                    onClick={() => {
                        void handleSubmit();
                    }}
                    disabled={loading || !isHydrated}
                    className="!bg-focus-300 shadow-lg shadow-black/20 !text-variant"
                />
            </ToolbarItem>
        </Popup>
    );
}
