'use client';

import { useEffect, useMemo, useState } from "react";
import { GenericSectionCard } from "@repo/custom-components";
import { HeaderSelectBox } from "@repo/devextreme";
import { NumberBox } from "devextreme-react/number-box";
import notify from "devextreme/ui/notify";
import { LIST_TYPE_OPERATION_OPTIONS } from "@/app/lib/constants/priceList.constants";
import { listTypesService } from "@repo/erp-services/priceLists/listTypes.service";
import { priceListsService } from "@repo/erp-services/priceLists/priceLists.service";
import { IFListType, IFOptionItem, IFPriceList } from "@repo/api-contracts/erp";

const ALL_VALUE = "ALL";

interface TableHeaderProps {
    selectedPriceListId: string | null;
    onPriceListChange: (id: string | null, priceList?: IFPriceList | null) => void;
    referencePricelistId?: string | null;
    onReferencePricelistChange?: (id: string | null) => void;
    quoteQty?: number | null;
    onQuoteQtyChange?: (qty: number | null) => void;
    disabled?: boolean;
    token: string | null;
    companyId: string | undefined;
    queryId?: string | null;
    onResetSelection?: () => void;
}

export default function TableHeader({
    selectedPriceListId,
    onPriceListChange,
    referencePricelistId = null,
    onReferencePricelistChange,
    quoteQty = null,
    onQuoteQtyChange,
    disabled = false,
    token,
    companyId,
    queryId,
    onResetSelection,
}: TableHeaderProps) {
    const [selectedOperation, setSelectedOperation] = useState<string>(ALL_VALUE);
    const [selectedListTypeId, setSelectedListTypeId] = useState<string>(ALL_VALUE);

    const [listTypes, setListTypes] = useState<IFListType[]>([]);
    const [priceLists, setPriceLists] = useState<IFPriceList[]>([]);
    const [referenceOptions, setReferenceOptions] = useState<IFOptionItem[]>([]);

    const [isLoadingListTypes, setIsLoadingListTypes] = useState<boolean>(false);
    const [isLoadingPriceLists, setIsLoadingPriceLists] = useState<boolean>(false);

    const selectedPriceList = useMemo(
        () => priceLists.find((pl) => pl.id === selectedPriceListId) || null,
        [priceLists, selectedPriceListId]
    );
    const isSaleList =
        (selectedPriceList?.pricelistType?.operation || "").toLowerCase() === "sale";

    const operationOptions = useMemo(
        () => [{ id: ALL_VALUE, name: "Todas" }, ...LIST_TYPE_OPERATION_OPTIONS],
        []
    );

    const listTypeOptions = useMemo(
        () => [{ id: ALL_VALUE, name: "Todos" }, ...listTypes],
        [listTypes]
    );

    useEffect(() => {
        const fetchListTypes = async () => {
            if (!token || !companyId) return;
            setIsLoadingListTypes(true);
            try {
                const opParam = selectedOperation === ALL_VALUE ? null : selectedOperation;
                const res = await listTypesService.getAll(token, companyId, 100, 0, opParam);
                setListTypes(res.items);
            } catch (err: any) {
                console.error("Error al obtener tipos de lista:", err);
                notify("No se pudieron obtener los tipos de listas", "error", 3000);
            } finally {
                setIsLoadingListTypes(false);
            }
        };
        fetchListTypes();
    }, [token, companyId, selectedOperation]);

    useEffect(() => {
        const fetchPriceLists = async () => {
            if (!token || !companyId) return;
            setIsLoadingPriceLists(true);
            try {
                const typeParam = selectedListTypeId === ALL_VALUE ? null : selectedListTypeId;
                const opParam = selectedOperation === ALL_VALUE ? null : selectedOperation;
                const res = await priceListsService.getAll(token, companyId, 100, 0, {
                    pricelistTypeId: typeParam,
                    operation: opParam,
                });
                setPriceLists(res.items);

                if (queryId && !selectedPriceListId) {
                    const matched = res.items.find((item) => item.id === queryId);
                    if (matched) {
                        onPriceListChange(queryId, matched);
                    }
                }
            } catch (err: any) {
                console.error("Error al obtener listas de precios:", err);
                notify("No se pudieron obtener las listas de precios", "error", 3000);
            } finally {
                setIsLoadingPriceLists(false);
            }
        };
        fetchPriceLists();
    }, [token, companyId, selectedListTypeId, selectedOperation]);

    useEffect(() => {
        if (!token || !companyId || !isSaleList) {
            setReferenceOptions([]);
            return;
        }
        let cancelled = false;
        priceListsService
            .getOptions(
                {
                    companyId,
                    operation: "reference",
                    state: "active",
                    limit: 100,
                },
                token
            )
            .then((res) => {
                if (!cancelled) setReferenceOptions(res.items || []);
            })
            .catch(() => {
                if (!cancelled) setReferenceOptions([]);
            });
        return () => {
            cancelled = true;
        };
    }, [token, companyId, isSaleList]);

    const handleOperationChange = (e: any) => {
        const value = e.value || ALL_VALUE;
        setSelectedOperation(value);
        setSelectedListTypeId(ALL_VALUE);
        onPriceListChange(null, null);
        onReferencePricelistChange?.(null);
        onResetSelection?.();
    };

    const handleListTypeChange = (e: any) => {
        const value = e.value || ALL_VALUE;
        setSelectedListTypeId(value);
        onPriceListChange(null, null);
        onReferencePricelistChange?.(null);
        onResetSelection?.();
    };

    const handlePriceListChange = (e: any) => {
        const value = (e.value as string | null) || null;
        const found = value ? priceLists.find((item) => item.id === value) || null : null;
        onPriceListChange(value, found);
        if ((found?.pricelistType?.operation || "").toLowerCase() !== "sale") {
            onReferencePricelistChange?.(null);
        }
        onResetSelection?.();
    };

    return (
        <GenericSectionCard
            variant="subtle"
            className="shrink-0 !border-variant/20 !p-0.5 !gap-1.5"
            titleClassName="!text-xs"
            bodyClassName="!p-2 !border-variant/20"
        >
            <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-x-2 gap-y-1.5">
                <div className="flex flex-col gap-0.5">
                    <label className="text-[11px] text-main/60 leading-tight">Operación</label>
                    <HeaderSelectBox
                        dataSource={operationOptions}
                        valueExpr="id"
                        displayExpr="name"
                        value={selectedOperation}
                        onValueChanged={handleOperationChange}
                        placeholder="Todas"
                        searchEnabled={true}
                        showClearButton={false}
                        stylingMode="filled"
                        disabled={disabled}
                        width="100%"
                    />
                </div>
                <div className="flex flex-col gap-0.5">
                    <label className="text-[11px] text-main/60 leading-tight">Tipo</label>
                    <HeaderSelectBox
                        dataSource={listTypeOptions}
                        valueExpr="id"
                        displayExpr="name"
                        value={selectedListTypeId}
                        onValueChanged={handleListTypeChange}
                        placeholder="Todos"
                        searchEnabled={true}
                        showClearButton={false}
                        stylingMode="filled"
                        disabled={disabled || isLoadingListTypes}
                        width="100%"
                    />
                </div>
                <div className="flex flex-col gap-0.5 col-span-2">
                    <label className="text-[11px] text-main/60 leading-tight">Lista</label>
                    <HeaderSelectBox
                        dataSource={priceLists}
                        valueExpr="id"
                        displayExpr="name"
                        value={selectedPriceListId}
                        onValueChanged={handlePriceListChange}
                        placeholder="Seleccione una lista..."
                        searchEnabled={true}
                        showClearButton={true}
                        stylingMode="filled"
                        disabled={disabled || isLoadingPriceLists}
                        width="100%"
                    />
                </div>

                {selectedPriceListId && (
                    <>
                        <div className="flex flex-col gap-0.5">
                            <label className="text-[11px] text-main/60 leading-tight">
                                Cantidad a cotizar
                            </label>
                            <NumberBox
                                value={quoteQty ?? undefined}
                                onValueChanged={(e) => {
                                    const raw = e.value;
                                    onQuoteQtyChange?.(
                                        raw !== null && raw !== undefined && Number(raw) > 0
                                            ? Number(raw)
                                            : null
                                    );
                                }}
                                min={1}
                                showClearButton={true}
                                showSpinButtons={true}
                                placeholder="Catálogo"
                                stylingMode="filled"
                                disabled={disabled}
                                width="100%"
                            />
                        </div>

                        {isSaleList && (
                            <div className="flex flex-col gap-0.5">
                                <label className="text-[11px] text-main/60 leading-tight">
                                    Referencia (PVP)
                                </label>
                                <HeaderSelectBox
                                    dataSource={referenceOptions}
                                    valueExpr="id"
                                    displayExpr="label"
                                    value={referencePricelistId}
                                    onValueChanged={(e) =>
                                        onReferencePricelistChange?.(e.value || null)
                                    }
                                    placeholder="Sin referencia..."
                                    searchEnabled={true}
                                    showClearButton={true}
                                    stylingMode="filled"
                                    disabled={disabled}
                                    width="100%"
                                />
                            </div>
                        )}
                    </>
                )}
            </div>
        </GenericSectionCard>
    );
}
