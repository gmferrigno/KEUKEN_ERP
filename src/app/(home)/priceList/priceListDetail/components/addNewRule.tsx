'use client';

import { priceListsService } from '@repo/erp-services/priceLists/priceLists.service';
import { pricesService } from '@repo/erp-services/priceLists/prices.service';
import { productsService } from '@repo/erp-services/product_services/products.service';
import { presentationsService } from '@repo/erp-services/product_services/presentations.service';
import {
    IFOptionItem,
    IFPresentation,
    IFPriceListItemCreate,
    IFReferencePeek,
} from '@repo/api-contracts/erp';
import { useAuth } from '@/contexts/AuthContext';
import { Button, SelectBox } from '@repo/devextreme';
import { NumberBox } from 'devextreme-react/number-box';
import { Popup, Position } from 'devextreme-react/popup';
import notify from 'devextreme/ui/notify';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ensureCatalog, useCatalogPackagingLevels } from '@repo/store';
import ProductOptionsSelect from '@repo/domain-ui/products/shared/components/ProductOptionsSelect';
import { formatOptionLabel } from '@repo/domain-ui/products/shared/lib/formatOptionLabel';
import { formatPrice } from '@/app/lib/utils/prittier';

export type AddNewRuleInitialData = {
    productId: string;
    productLabel?: string;
    productCode?: string;
    priceTarget: number;
    /** Ítems con regla específica ya visibles en el grid (semilla síncrona). */
    occupiedItemIds?: string[];
};

interface AddNewRuleProps {
    isOpen: boolean;
    onClose: () => void;
    /** Limpieza del padre (initialData) solo acá — no en onClose/onHiding. */
    onHidden?: () => void;
    onSuccess: () => void;
    pricelistId: string;
    pricelistOperation?: string | null;
    referencePricelistId?: string | null;
    queueInBulk?: boolean;
    onQueueRule?: (rule: IFPriceListItemCreate, summaryLabel: string) => void;
    /** Ítems ya encolados en el lote bulk (misma sesión de edición). */
    queuedItemIds?: string[];
    initialData?: AddNewRuleInitialData;
}

const FIXED_DEFAULT_OPERATIONS = new Set(['offer', 'fixed', 'reference']);

/**
 * Alta de regla. Seed solo al abrir (sessionKey); selects montan con contentReady
 * para no flash vacío→valor. Limpieza en onHidden (skill modal re-render).
 */
export default function AddNewRule({
    isOpen,
    onClose,
    onHidden,
    onSuccess,
    pricelistId,
    pricelistOperation,
    referencePricelistId,
    queueInBulk = false,
    onQueueRule,
    queuedItemIds = [],
    initialData,
}: AddNewRuleProps) {
    const { token, currentCompany } = useAuth();
    const packagingLevels = useCatalogPackagingLevels();
    const initialDataRef = useRef(initialData);
    initialDataRef.current = initialData;
    const sessionKeyRef = useRef<string | null>(null);
    const occupiedItemIdsRef = useRef<Set<string>>(new Set());

    const opLower = (pricelistOperation || '').toLowerCase();
    const isSaleList = opLower === 'sale';

    const [contentReady, setContentReady] = useState(false);
    const [productId, setProductId] = useState('');
    const [productLabel, setProductLabel] = useState('');
    const [productCode, setProductCode] = useState<string | null>(null);
    const [productLocked, setProductLocked] = useState(false);
    const [itemId, setItemId] = useState('');
    const [itemLabel, setItemLabel] = useState('');
    const [breakpointMode, setBreakpointMode] = useState<
        'packaging' | 'presentation'
    >('packaging');
    const [breakpointPackagingLevelCode, setBreakpointPackagingLevelCode] =
        useState('UNIDAD');
    const [breakpointPresentationId, setBreakpointPresentationId] =
        useState<string>('');
    const [presentations, setPresentations] = useState<IFPresentation[]>([]);
    const [base, setBase] = useState<'fixed' | 'cost'>('fixed');
    const [priceTarget, setPriceTarget] = useState<number>(0);
    const [marginOverCost, setMarginOverCost] = useState<number>(0);
    const [maxDiscountPct, setMaxDiscountPct] = useState<number | null>(null);
    const [payoutPercent, setPayoutPercent] = useState<number | null>(null);
    const [payoutBaseCap, setPayoutBaseCap] = useState<number | null>(null);
    const [refPeek, setRefPeek] = useState<IFReferencePeek | null>(null);
    const [loading, setLoading] = useState(false);
    /** Ítems del producto (vía GET product/full) para el select local. */
    const [productItemOptions, setProductItemOptions] = useState<IFOptionItem[]>(
        []
    );
    const [productItemsLoading, setProductItemsLoading] = useState(false);
    /** Ítems del producto que ya tienen regla específica en la lista. */
    const [occupiedItemIds, setOccupiedItemIds] = useState<Set<string>>(
        () => new Set()
    );
    /** Refinado en background; el select se monta ya con la semilla del grid. */
    const [occupiedRefining, setOccupiedRefining] = useState(false);
    occupiedItemIdsRef.current = occupiedItemIds;

    const applySeed = useCallback((snapshot: AddNewRuleInitialData | undefined) => {
        const seedProductId = snapshot?.productId || '';
        const seedPrice = snapshot?.priceTarget || 0;
        const seedLabel = snapshot?.productLabel || '';
        const seedCode = snapshot?.productCode || null;
        const seedOccupied = new Set([
            ...(snapshot?.occupiedItemIds || []),
            ...queuedItemIds,
        ].filter(Boolean));

        setProductId(seedProductId);
        setProductLabel(seedLabel);
        setProductCode(seedCode);
        setProductLocked(Boolean(seedProductId));
        setItemId('');
        setItemLabel('');
        setBreakpointMode('packaging');
        setBreakpointPackagingLevelCode('UNIDAD');
        setBreakpointPresentationId('');
        setPresentations([]);
        const defaultBase: 'fixed' | 'cost' =
            seedPrice > 0
                ? 'fixed'
                : FIXED_DEFAULT_OPERATIONS.has(opLower)
                  ? 'fixed'
                  : 'cost';
        setBase(defaultBase);
        setPriceTarget(seedPrice);
        setMarginOverCost(0);
        setMaxDiscountPct(null);
        setPayoutPercent(null);
        setPayoutBaseCap(null);
        setRefPeek(null);
        setProductItemOptions([]);
        setProductItemsLoading(false);
        setOccupiedItemIds(seedOccupied);
        setOccupiedRefining(false);
        void ensureCatalog('packagingLevels').catch(console.error);
    }, [opLower, queuedItemIds]);

    /**
     * Ítems solo del producto (product/full) + ocupación por quote en paralelo
     * de esos IDs. Evita GET /items sin filtro efectivo (traía todo el catálogo).
     */
    useEffect(() => {
        if (!isOpen || !contentReady || !token || !pricelistId || !productId) {
            setProductItemOptions([]);
            setProductItemsLoading(false);
            setOccupiedItemIds(new Set(queuedItemIds));
            setOccupiedRefining(false);
            return;
        }

        let cancelled = false;
        const seed = new Set(
            [
                ...(initialDataRef.current?.occupiedItemIds || []),
                ...queuedItemIds,
            ].filter(Boolean)
        );
        setOccupiedItemIds(seed);
        occupiedItemIdsRef.current = seed;
        setProductItemsLoading(true);
        setOccupiedRefining(true);

        const loadProductItemsAndOccupied = async () => {
            const next = new Set(seed);

            try {
                const full = await productsService.getFullById(
                    productId,
                    token,
                    currentCompany?.id
                );
                if (cancelled) return;

                const options: IFOptionItem[] = (full.items || [])
                    .filter((item) => item?.id && item.active !== false)
                    .map((item) => ({
                        id: item.id,
                        code: item.sku || undefined,
                        label:
                            item.itemDisplayName ||
                            item.itemName ||
                            item.sku ||
                            'Sin nombre',
                    }));
                setProductItemOptions(options);

                const pendingIds = options
                    .map((item) => item.id)
                    .filter((id) => !next.has(id));

                if (pendingIds.length > 0) {
                    const quotes = await Promise.all(
                        pendingIds.map(async (id) => {
                            try {
                                const quote = await pricesService.quote(
                                    pricelistId,
                                    id,
                                    token,
                                    { companyId: currentCompany?.id }
                                );
                                return {
                                    id,
                                    scope: String(
                                        quote.pricingScope || ''
                                    ).toLowerCase(),
                                };
                            } catch {
                                return null;
                            }
                        })
                    );
                    if (cancelled) return;

                    let grew = false;
                    for (const row of quotes) {
                        if (row?.scope === 'item') {
                            next.add(row.id);
                            grew = true;
                        }
                    }

                    if (grew) {
                        occupiedItemIdsRef.current = next;
                        setOccupiedItemIds(next);
                    }
                }
            } catch (error) {
                console.error('Error loading product items for rule modal:', error);
                if (!cancelled) setProductItemOptions([]);
            } finally {
                if (!cancelled) {
                    setProductItemsLoading(false);
                    setOccupiedRefining(false);
                }
            }
        };

        void loadProductItemsAndOccupied();

        return () => {
            cancelled = true;
        };
    }, [
        isOpen,
        contentReady,
        token,
        pricelistId,
        productId,
        currentCompany?.id,
        queuedItemIds,
    ]);

    const availableItemOptions = useMemo(
        () =>
            productItemOptions.filter(
                (item) => !item?.id || !occupiedItemIds.has(item.id)
            ),
        [productItemOptions, occupiedItemIds]
    );

    useEffect(() => {
        if (!isOpen) {
            setContentReady(false);
            sessionKeyRef.current = null;
            return;
        }

        const snapshot = initialDataRef.current;
        const sessionKey = `${snapshot?.productId ?? ''}|${snapshot?.priceTarget ?? 0}|${opLower}`;
        if (sessionKeyRef.current === sessionKey) return;
        sessionKeyRef.current = sessionKey;

        setContentReady(false);
        applySeed(snapshot);
        // Montar selects recién con value+label ya seteados (evita byKey/flash).
        requestAnimationFrame(() => {
            setContentReady(true);
        });
    }, [isOpen, initialData?.productId, initialData?.priceTarget, opLower, applySeed]);

    const handleHidden = useCallback(() => {
        setLoading(false);
        setContentReady(false);
        sessionKeyRef.current = null;
        applySeed(undefined);
        onHidden?.();
    }, [applySeed, onHidden]);

    useEffect(() => {
        if (!isOpen || !contentReady || !token || !itemId) {
            if (!itemId) {
                setPresentations([]);
                setBreakpointMode('packaging');
                setBreakpointPresentationId('');
            }
            return;
        }
        let cancelled = false;
        presentationsService
            .getAllbyItem(
                { itemId, limit: 100, offset: 0 },
                token,
                false,
                currentCompany?.id
            )
            .then((res) => {
                if (!cancelled) setPresentations(res.items || []);
            })
            .catch(() => {
                if (!cancelled) setPresentations([]);
            });

        return () => {
            cancelled = true;
        };
    }, [isOpen, contentReady, token, itemId, currentCompany?.id]);

    useEffect(() => {
        if (
            !isOpen ||
            !contentReady ||
            !token ||
            !isSaleList ||
            !referencePricelistId ||
            !itemId
        ) {
            setRefPeek(null);
            return;
        }

        const timer = setTimeout(() => {
            pricesService
                .referencePeek(
                    pricelistId,
                    {
                        itemId,
                        referencePricelistId,
                        saleUnitPrice: base === 'fixed' ? priceTarget : undefined,
                    },
                    token,
                    currentCompany?.id
                )
                .then(setRefPeek)
                .catch(() => setRefPeek(null));
        }, 250);

        return () => clearTimeout(timer);
    }, [
        isOpen,
        contentReady,
        token,
        isSaleList,
        referencePricelistId,
        itemId,
        base,
        priceTarget,
        pricelistId,
        currentCompany?.id,
    ]);

    const handleCreate = async () => {
        if (!pricelistId || !productId || !base) {
            notify('Por favor complete los campos obligatorios', 'warning', 3000);
            return;
        }
        if (base === 'fixed' && (!priceTarget || priceTarget <= 0)) {
            notify(
                'El precio objetivo debe ser mayor a 0 cuando la base es Fija',
                'warning',
                3000
            );
            return;
        }
        if (breakpointMode === 'presentation' && (!itemId || !breakpointPresentationId)) {
            notify(
                'Para definir breakpoint por presentación debe seleccionar ítem y presentación',
                'warning',
                3500
            );
            return;
        }
        if (!token) {
            notify('Error de autenticación', 'error', 3000);
            return;
        }

        const data: IFPriceListItemCreate = {
            pricelistId,
            productId,
            itemId: itemId ? itemId : null,
            type: 'regular',
            ...(breakpointMode === 'presentation' && breakpointPresentationId
                ? { breakpointPresentationId }
                : {
                      breakpointPackagingLevelCode:
                          breakpointPackagingLevelCode || 'UNIDAD',
                  }),
            base,
            ...(base === 'fixed' ? { priceTarget: Number(priceTarget) || 0 } : {}),
            ...(base === 'cost'
                ? { marginOverCost: Number(marginOverCost) || 0 }
                : {}),
            ...(maxDiscountPct !== null && maxDiscountPct !== undefined
                ? { maxDiscountPct: Number(maxDiscountPct) }
                : {}),
            ...(payoutPercent !== null && payoutPercent !== undefined
                ? { payoutPercent: Number(payoutPercent) }
                : {}),
            ...(payoutBaseCap !== null && payoutBaseCap !== undefined
                ? { payoutBaseCap: Number(payoutBaseCap) }
                : {}),
        };

        if (queueInBulk && onQueueRule) {
            const label = itemLabel || productLabel || itemId || productId;
            onQueueRule(data, label);
            notify('Regla agregada al lote pendiente de guardado', 'info', 2500);
            onClose();
            return;
        }

        setLoading(true);
        try {
            await priceListsService.addRule(data, token);
            notify('Regla de precio añadida correctamente', 'success', 3000);
            onSuccess();
            onClose();
        } catch (error: any) {
            console.error('Error adding rule:', error);
            notify(error.message || 'Error al crear la regla', 'error', 3500);
        } finally {
            setLoading(false);
        }
    };

    return (
        <Popup
            visible={isOpen}
            onHiding={() => {
                if (!loading) onClose();
            }}
            onHidden={handleHidden}
            dragEnabled={false}
            hideOnOutsideClick={!loading}
            showCloseButton={!loading}
            showTitle={true}
            title={queueInBulk ? 'Añadir regla al lote' : 'Añadir nueva regla'}
            width={620}
            height="auto"
            maxHeight="90vh"
            className="custom-popup"
            deferRendering={false}
            onShown={(e) => {
                e.component.repaint();
            }}
        >
            <Position at="center" my="center" />
            <div className="flex flex-col gap-4 p-2 max-h-[78vh] overflow-y-auto custom-scrollbar">
                {!contentReady ? (
                    <div className="animate-pulse flex flex-col gap-3 py-2">
                        <div className="h-10 rounded-dx bg-main/10 w-full" />
                        <div className="h-10 rounded-dx bg-main/10 w-full" />
                        <div className="h-24 rounded-dx bg-main/10 w-full" />
                    </div>
                ) : (
                    <>
                        <div className="flex flex-col gap-2">
                            <label className="text-sm font-medium text-main/80">
                                Producto *
                            </label>
                            <ProductOptionsSelect
                                key={`product-${productLocked ? productId : 'free'}`}
                                token={token}
                                companyId={currentCompany?.id}
                                value={productId || null}
                                selectedLabel={productLabel || null}
                                selectedCode={productCode}
                                resolveProductById={!productLocked}
                                onValueChanged={(e) => {
                                    if (!e.event || productLocked) return;
                                    setProductId(e.value ? String(e.value) : '');
                                    const selectedItem =
                                        e.component?.option?.('selectedItem');
                                    setProductLabel(selectedItem?.label || '');
                                    setProductCode(selectedItem?.code || null);
                                    setItemId('');
                                    setItemLabel('');
                                }}
                                placeholder="Seleccione un producto..."
                                readOnly={productLocked}
                                disabled={productLocked}
                                dropDownOptions={{
                                    wrapperAttr: { class: 'popup-menu-container' },
                                }}
                                width="100%"
                            />
                        </div>

                        <div className="flex flex-col gap-2">
                            <label className="text-sm font-medium text-main/80">
                                Ítem
                                {(productItemsLoading || occupiedRefining) &&
                                productId ? (
                                    <span className="ml-2 text-xs font-normal text-main/40">
                                        actualizando…
                                    </span>
                                ) : null}
                            </label>
                            <SelectBox
                                items={productId ? availableItemOptions : []}
                                valueExpr="id"
                                displayExpr={formatOptionLabel}
                                value={itemId || null}
                                onValueChanged={(e) => {
                                    if (!e.event) return;
                                    setItemId(e.value ? String(e.value) : '');
                                    const selectedItem = e.component?.option?.(
                                        'selectedItem'
                                    ) as IFOptionItem | null;
                                    setItemLabel(
                                        selectedItem
                                            ? formatOptionLabel(selectedItem)
                                            : ''
                                    );
                                }}
                                placeholder={
                                    !productId
                                        ? 'Seleccione un producto primero'
                                        : productItemsLoading
                                          ? 'Cargando ítems del producto…'
                                          : 'Vacío = regla para todo el producto'
                                }
                                noDataText="No hay ítems sin regla para este producto"
                                searchEnabled
                                searchExpr={['label', 'code']}
                                showClearButton
                                disabled={!productId || productItemsLoading}
                                stylingMode="filled"
                                dropDownOptions={{
                                    wrapperAttr: {
                                        class: 'popup-menu-container',
                                    },
                                }}
                                width="100%"
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            {itemId && presentations.length > 0 && (
                                <div className="flex flex-col gap-2 col-span-2">
                                    <label className="text-sm font-medium text-main/80">
                                        Tipo de regla
                                    </label>
                                    <SelectBox
                                        items={[
                                            { id: 'packaging', name: 'Nivel de empaque' },
                                            {
                                                id: 'presentation',
                                                name: 'Presentación específica',
                                            },
                                        ]}
                                        valueExpr="id"
                                        displayExpr="name"
                                        value={breakpointMode}
                                        onValueChanged={(e) =>
                                            setBreakpointMode(e.value || 'packaging')
                                        }
                                        stylingMode="filled"
                                        dropDownOptions={{
                                            wrapperAttr: {
                                                class: 'popup-menu-container',
                                            },
                                        }}
                                        width="100%"
                                    />
                                </div>
                            )}

                            {breakpointMode === 'presentation' && itemId ? (
                                <div className="flex flex-col gap-2">
                                    <label className="text-sm font-medium text-main/80">
                                        Presentación *
                                    </label>
                                    <SelectBox
                                        items={presentations}
                                        valueExpr="id"
                                        displayExpr="name"
                                        value={breakpointPresentationId}
                                        onValueChanged={(e) =>
                                            setBreakpointPresentationId(e.value || '')
                                        }
                                        placeholder="Seleccione presentación..."
                                        searchEnabled={true}
                                        stylingMode="filled"
                                        dropDownOptions={{
                                            wrapperAttr: {
                                                class: 'popup-menu-container',
                                            },
                                        }}
                                        width="100%"
                                    />
                                </div>
                            ) : (
                                <div className="flex flex-col gap-2">
                                    <label className="text-sm font-medium text-main/80">
                                        Nivel de empaque *
                                    </label>
                                    <SelectBox
                                        items={packagingLevels}
                                        valueExpr="code"
                                        displayExpr="name"
                                        value={breakpointPackagingLevelCode}
                                        onValueChanged={(e) =>
                                            setBreakpointPackagingLevelCode(
                                                e.value || 'UNIDAD'
                                            )
                                        }
                                        placeholder="Seleccione un nivel..."
                                        searchEnabled={true}
                                        stylingMode="filled"
                                        dropDownOptions={{
                                            wrapperAttr: {
                                                class: 'popup-menu-container',
                                            },
                                        }}
                                        width="100%"
                                    />
                                </div>
                            )}

                            <div className="flex flex-col gap-2">
                                <label className="text-sm font-medium text-main/80">
                                    Base de cálculo *
                                </label>
                                <SelectBox
                                    items={[
                                        { id: 'fixed', name: 'Precio fijo' },
                                        { id: 'cost', name: 'Margen sobre costo' },
                                    ]}
                                    valueExpr="id"
                                    displayExpr="name"
                                    value={base}
                                    onValueChanged={(e) => setBase(e.value)}
                                    stylingMode="filled"
                                    dropDownOptions={{
                                        wrapperAttr: {
                                            class: 'popup-menu-container',
                                        },
                                    }}
                                    width="100%"
                                />
                            </div>

                            {base === 'fixed' ? (
                                <div className="flex flex-col gap-2">
                                    <label className="text-sm font-medium text-main/80">
                                        Precio neto objetivo *
                                    </label>
                                    <NumberBox
                                        value={priceTarget}
                                        onValueChanged={(e) =>
                                            setPriceTarget(Number(e.value) || 0)
                                        }
                                        min={0}
                                        format="#,##0.00"
                                        stylingMode="filled"
                                        width="100%"
                                    />
                                </div>
                            ) : (
                                <div className="flex flex-col gap-2">
                                    <label className="text-sm font-medium text-main/80">
                                        Margen sobre costo (%) *
                                    </label>
                                    <NumberBox
                                        value={marginOverCost}
                                        onValueChanged={(e) =>
                                            setMarginOverCost(Number(e.value) || 0)
                                        }
                                        min={0}
                                        format="#,##0.00"
                                        showSpinButtons={true}
                                        stylingMode="filled"
                                        width="100%"
                                    />
                                </div>
                            )}

                            <div className="flex flex-col gap-2">
                                <label className="text-sm font-medium text-main/80">
                                    Descuento máx. (%)
                                </label>
                                <NumberBox
                                    value={maxDiscountPct ?? undefined}
                                    onValueChanged={(e) =>
                                        setMaxDiscountPct(
                                            e.value === null || e.value === undefined
                                                ? null
                                                : Number(e.value)
                                        )
                                    }
                                    min={0}
                                    max={100}
                                    format="#,##0.##"
                                    showClearButton={true}
                                    placeholder="Hereda de la lista"
                                    stylingMode="filled"
                                    width="100%"
                                />
                            </div>

                            <div className="flex flex-col gap-2">
                                <label className="text-sm font-medium text-main/80">
                                    GAP payout (0–1)
                                </label>
                                <NumberBox
                                    value={payoutPercent ?? undefined}
                                    onValueChanged={(e) =>
                                        setPayoutPercent(
                                            e.value === null || e.value === undefined
                                                ? null
                                                : Number(e.value)
                                        )
                                    }
                                    min={0}
                                    max={1}
                                    step={0.01}
                                    format="#0.####"
                                    showClearButton={true}
                                    placeholder="Ej: 0.10"
                                    stylingMode="filled"
                                    width="100%"
                                />
                            </div>

                            <div className="flex flex-col gap-2">
                                <label className="text-sm font-medium text-main/80">
                                    GAP tope base
                                </label>
                                <NumberBox
                                    value={payoutBaseCap ?? undefined}
                                    onValueChanged={(e) =>
                                        setPayoutBaseCap(
                                            e.value === null || e.value === undefined
                                                ? null
                                                : Number(e.value)
                                        )
                                    }
                                    min={0}
                                    format="#,##0.00"
                                    showClearButton={true}
                                    placeholder="Vacío o 0 = sin tope"
                                    stylingMode="filled"
                                    width="100%"
                                />
                            </div>
                        </div>

                        {refPeek && refPeek.referenceUnitPrice !== null && (
                            <div className="rounded-dx bg-focus-500/10 border border-focus-500/30 px-3 py-2 text-xs flex items-center justify-between">
                                <span className="text-main/80">
                                    PVP sugerido (referencia):{' '}
                                    <strong className="text-main">
                                        {formatPrice(refPeek.referenceUnitPrice)}
                                    </strong>
                                </span>
                                {refPeek.referenceDiffUnit !== null && (
                                    <span
                                        className={`font-bold ${
                                            refPeek.referenceDiffUnit > 0
                                                ? 'text-amber-500'
                                                : 'text-emerald-500'
                                        }`}
                                    >
                                        Dif:{' '}
                                        {refPeek.referenceDiffUnit > 0 ? '+' : ''}
                                        {formatPrice(refPeek.referenceDiffUnit)}
                                    </span>
                                )}
                            </div>
                        )}
                    </>
                )}

                <div className="flex justify-end gap-2 mt-4 pt-4 border-t border-main/10">
                    <Button
                        text="Cancelar"
                        stylingMode="text"
                        onClick={onClose}
                        disabled={loading || !contentReady}
                        className="!rounded-dx !bg-main/10"
                    />
                    <Button
                        text={
                            loading
                                ? 'Guardando...'
                                : queueInBulk
                                  ? 'Agregar al lote'
                                  : 'Crear regla'
                        }
                        type="default"
                        stylingMode="contained"
                        onClick={handleCreate}
                        disabled={loading || !contentReady}
                        className="!bg-focus-300 !text-variant"
                    />
                </div>
            </div>
        </Popup>
    );
}
