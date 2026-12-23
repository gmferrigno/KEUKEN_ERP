'use client';

import { useAuth } from '@/contexts/AuthContext';
import type { IFItemPriceQuote } from '@repo/api-contracts/erp';
import { pricesService } from '@repo/erp-services/priceLists/prices.service';
import notify from 'devextreme/ui/notify';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CartAddInput, PosCartLine } from '../types';
import {
    cartDisplayQty,
    cartLineKey,
    clampPct,
    lineNet,
    theoreticalBillingQty,
} from '../utils';

const QTY_EPSILON = 1e-6;

/**
 * Replica local de la validación de términos de venta del BE (MOQ y múltiplo en U.M. base)
 * para no recotizar al cambiar cantidad: el precio regular no depende de qty.
 */
const validateQtyAgainstQuote = (
    quote: IFItemPriceQuote,
    qty: number
): string | null => {
    const minQty = Number(quote.minSaleQtyEffective) || 0;
    const multiple = Number(quote.saleMultipleEffective) || 0;
    if (minQty > 0 && qty + QTY_EPSILON < minQty) {
        return `La cantidad mínima de venta es ${minQty}`;
    }
    if (multiple > 1) {
        const remainder = qty % multiple;
        if (remainder > QTY_EPSILON && multiple - remainder > QTY_EPSILON) {
            return `La cantidad debe ser múltiplo de ${multiple}`;
        }
    }
    return null;
};

type UsePosCartArgs = {
    customerId: string | null;
    defaultPricelistId: string | null;
    ensureSaleSetup: () => boolean;
    onLineAdded?: () => void;
};

/** Gestiona el carrito POS cotizando cada ítem contra GET /price/{pricelist_id}/{item_id}. */
export function usePosCart({
    customerId,
    defaultPricelistId,
    ensureSaleSetup,
    onLineAdded,
}: UsePosCartArgs) {
    const { token, currentCompany } = useAuth();

    const [cart, setCart] = useState<PosCartLine[]>([]);
    const [orderDiscountPct, setOrderDiscountPct] = useState(0);
    const [orderDiscountAmount, setOrderDiscountAmount] = useState(0);

    const quoteCacheRef = useRef<Map<string, IFItemPriceQuote | 'not_found'>>(
        new Map()
    );
    const cartRef = useRef<PosCartLine[]>(cart);
    cartRef.current = cart;
    const onLineAddedRef = useRef(onLineAdded);
    onLineAddedRef.current = onLineAdded;

    const getQuoteCacheEntry = useCallback(
        (
            pricelistId: string,
            itemId: string,
            presentationId?: string | null
        ): IFItemPriceQuote | 'not_found' | undefined =>
            quoteCacheRef.current.get(
                `${pricelistId}:${itemId}:${presentationId || ''}`
            ),
        []
    );

    const quoteItemFromBackend = useCallback(
        async (
            pricelistId: string,
            itemId: string,
            qty: number,
            presentationId?: string | null
        ): Promise<IFItemPriceQuote | null> => {
            if (!token) return null;
            const cacheKey = `${pricelistId}:${itemId}:${presentationId || ''}`;
            const cached = quoteCacheRef.current.get(cacheKey);
            if (cached === 'not_found') {
                throw Object.assign(
                    new Error('La lista no tiene reglas para este producto'),
                    { status: 404 }
                );
            }
            if (cached) {
                const invalid = validateQtyAgainstQuote(cached, qty);
                if (invalid) {
                    throw Object.assign(new Error(invalid), { status: 422 });
                }
                return cached;
            }

            try {
                const quoted = await pricesService.quote(
                    pricelistId,
                    itemId,
                    token,
                    {
                        qty,
                        presentationId,
                        companyId: currentCompany?.id,
                    }
                );
                quoteCacheRef.current.set(cacheKey, quoted);
                return quoted;
            } catch (error: any) {
                const status = error?.status ?? error?.statusCode;
                if (status === 404) {
                    quoteCacheRef.current.set(cacheKey, 'not_found');
                }
                throw error;
            }
        },
        [token, currentCompany?.id]
    );

    const cartSubtotal = useMemo(
        () => cart.reduce((sum, line) => sum + lineNet(line), 0),
        [cart]
    );

    useEffect(() => {
        const pct = clampPct(orderDiscountPct);
        const nextAmount = Number(((cartSubtotal * pct) / 100).toFixed(2));
        setOrderDiscountAmount((prev) => (prev === nextAmount ? prev : nextAmount));
    }, [cartSubtotal, orderDiscountPct]);

    const effectiveOrderDiscount = useMemo(() => {
        return Math.min(
            cartSubtotal,
            cartSubtotal * (clampPct(orderDiscountPct) / 100)
        );
    }, [cartSubtotal, orderDiscountPct]);

    const cartTotal = useMemo(
        () => Math.max(0, cartSubtotal - effectiveOrderDiscount),
        [cartSubtotal, effectiveOrderDiscount]
    );

    const cartCount = useMemo(
        () => cart.reduce((sum, line) => sum + cartDisplayQty(line), 0),
        [cart]
    );

    const cartQtyByItemId = useMemo(() => {
        const map = new Map<string, number>();
        for (const line of cart) {
            map.set(
                line.itemId,
                (map.get(line.itemId) || 0) + cartDisplayQty(line)
            );
        }
        return map;
    }, [cart]);

    const cartQtyByPresentationId = useMemo(() => {
        const map = new Map<string, number>();
        for (const line of cart) {
            if (!line.presentationId) continue;
            map.set(
                line.presentationId,
                (map.get(line.presentationId) || 0) + cartDisplayQty(line)
            );
        }
        return map;
    }, [cart]);

    const addCartEntry = useCallback(
        async (input: CartAddInput) => {
            if (!customerId || !defaultPricelistId) {
                ensureSaleSetup();
                return;
            }

            const listId = defaultPricelistId;
            const isDual = Boolean(input.isDualUom);
            const entryQty = Math.max(1, input.quantity || 1);
            const ratio =
                input.uomRatio != null && Number(input.uomRatio) > 0
                    ? Number(input.uomRatio)
                    : null;
            const secQty = isDual ? entryQty : null;
            const billingQty = isDual
                ? input.productUomQty != null && Number(input.productUomQty) > 0
                    ? Number(input.productUomQty)
                    : theoreticalBillingQty(entryQty, ratio)
                : entryQty;
            const key = cartLineKey(input.itemId, input.presentationId);

            const existingLine = cartRef.current.find((l) => l.key === key);
            const targetQty = existingLine
                ? existingLine.quantity + billingQty
                : billingQty;

            let unitPrice = existingLine?.unitPrice ?? 0;
            if (existingLine) {
                if (existingLine.pricelistId) {
                    const cached = getQuoteCacheEntry(
                        existingLine.pricelistId,
                        input.itemId,
                        input.presentationId
                    );
                    if (cached && cached !== 'not_found') {
                        const invalid = validateQtyAgainstQuote(
                            cached,
                            targetQty
                        );
                        if (invalid) {
                            notify(invalid, 'warning', 3500);
                            return;
                        }
                    }
                }
            } else if (listId) {
                try {
                    const quoted = await quoteItemFromBackend(
                        listId,
                        input.itemId,
                        targetQty,
                        input.presentationId
                    );
                    if (quoted) {
                        unitPrice = quoted.price ?? quoted.priceWithTax ?? unitPrice;
                    }
                } catch (error: any) {
                    const status = error?.status ?? error?.statusCode;
                    if (status === 422) {
                        notify(
                            error instanceof Error
                                ? error.message
                                : 'Cantidad inválida para los términos de venta de la lista',
                            'warning',
                            3500
                        );
                        return;
                    }
                }
            }

            const discountPct = clampPct(input.discountPct ?? 0);

            setCart((prev) => {
                const existing = prev.find((line) => line.key === key);
                if (existing) {
                    return prev.map((line) => {
                        if (line.key !== key) return line;
                        if (line.isDualUom || isDual) {
                            const nextSec =
                                (Number(line.secQuantity) || 0) +
                                (secQty || entryQty);
                            const nextBilling =
                                line.quantity +
                                (isDual
                                    ? billingQty
                                    : theoreticalBillingQty(
                                          entryQty,
                                          line.uomRatio ?? ratio
                                      ));
                            return {
                                ...line,
                                unitPrice,
                                isDualUom: true,
                                secQuantity: nextSec,
                                quantity: nextBilling,
                                secUomId: line.secUomId || input.secUomId || null,
                                secUomName:
                                    line.secUomName || input.secUomName || null,
                                productUomId:
                                    line.productUomId ||
                                    input.productUomId ||
                                    null,
                                productUomName:
                                    line.productUomName ||
                                    input.productUomName ||
                                    null,
                                uomRatio: line.uomRatio ?? ratio,
                            };
                        }
                        return {
                            ...line,
                            unitPrice,
                            quantity: line.quantity + entryQty,
                        };
                    });
                }
                return [
                    ...prev,
                    {
                        key,
                        itemId: input.itemId,
                        productId: input.productId || '',
                        productCode: input.productCode,
                        productDescription: input.productDescription,
                        presentationId: input.presentationId || null,
                        presentationName: input.presentationName || null,
                        barcode: input.barcode || null,
                        pricelistId: listId,
                        unitPrice,
                        discountPct,
                        quantity: billingQty,
                        productUomId: input.productUomId || null,
                        productUomName: input.productUomName || null,
                        isDualUom: isDual,
                        secQuantity: secQty,
                        secUomId: isDual ? input.secUomId || null : null,
                        secUomName: isDual ? input.secUomName || null : null,
                        uomRatio: isDual ? ratio : null,
                    },
                ];
            });
            onLineAddedRef.current?.();
        },
        [
            customerId,
            defaultPricelistId,
            ensureSaleSetup,
            getQuoteCacheEntry,
            quoteItemFromBackend,
        ]
    );

    const updateLine = useCallback(
        (key: string, patch: Partial<PosCartLine>) => {
            const currentLine = cartRef.current.find((l) => l.key === key);
            setCart((prev) =>
                prev
                    .map((line) => {
                        if (line.key !== key) return line;
                        const next = { ...line, ...patch };

                        if (patch.secQuantity !== undefined && next.isDualUom) {
                            const sec = Math.max(0, Number(patch.secQuantity) || 0);
                            next.secQuantity = sec;
                            if (patch.quantity === undefined) {
                                next.quantity = theoreticalBillingQty(
                                    sec,
                                    next.uomRatio
                                );
                            }
                        }

                        if (patch.discountPct !== undefined) {
                            next.discountPct = clampPct(patch.discountPct);
                        }
                        if (patch.unitPrice !== undefined) {
                            next.unitPrice = Math.max(0, patch.unitPrice || 0);
                        }
                        if (patch.quantity !== undefined) {
                            next.quantity = Math.max(0, Number(patch.quantity) || 0);
                        }

                        const removeDual =
                            next.isDualUom &&
                            ((next.secQuantity != null && next.secQuantity <= 0) ||
                                next.quantity <= 0);
                        const removeSimple =
                            !next.isDualUom &&
                            patch.quantity !== undefined &&
                            next.quantity <= 0;
                        if (removeDual || removeSimple) return null;

                        return next;
                    })
                    .filter(Boolean) as PosCartLine[]
            );

            if (
                currentLine &&
                currentLine.pricelistId &&
                (patch.quantity !== undefined || patch.secQuantity !== undefined)
            ) {
                const nextQty =
                    patch.quantity !== undefined
                        ? Number(patch.quantity)
                        : patch.secQuantity !== undefined && currentLine.isDualUom
                          ? theoreticalBillingQty(
                                Number(patch.secQuantity) || 0,
                                currentLine.uomRatio
                            )
                          : currentLine.quantity;

                if (nextQty > 0) {
                    const cached = getQuoteCacheEntry(
                        currentLine.pricelistId,
                        currentLine.itemId,
                        currentLine.presentationId
                    );
                    if (cached && cached !== 'not_found') {
                        const invalid = validateQtyAgainstQuote(
                            cached,
                            nextQty
                        );
                        if (invalid) {
                            notify(invalid, 'warning', 3500);
                        }
                    }
                }
            }
        },
        [getQuoteCacheEntry]
    );

    const changeLinePricelist = useCallback(
        async (key: string, itemId: string, pricelistId: string | null) => {
            const currentLine = cartRef.current.find((l) => l.key === key);
            if ((currentLine?.pricelistId || null) === (pricelistId || null)) {
                return;
            }
            if (!pricelistId) {
                updateLine(key, { pricelistId: null });
                return;
            }

            const qty = currentLine?.quantity && currentLine.quantity > 0 ? currentLine.quantity : 1;

            try {
                const quoted = await quoteItemFromBackend(
                    pricelistId,
                    itemId,
                    qty,
                    currentLine?.presentationId
                );
                const price = quoted?.price ?? quoted?.priceWithTax ?? null;
                if (price != null) {
                    updateLine(key, { pricelistId, unitPrice: price });
                    notify('Precio actualizado desde la lista', 'success', 1500);
                } else {
                    updateLine(key, { pricelistId });
                    notify(
                        'La lista no tiene precio para este producto; cargalo manualmente',
                        'warning',
                        3000
                    );
                }
            } catch (error: any) {
                const status = error?.status ?? error?.statusCode;
                if (status === 404) {
                    updateLine(key, { pricelistId });
                    notify(
                        'La lista no tiene reglas para este producto; cargalo manualmente',
                        'warning',
                        3000
                    );
                    return;
                }
                updateLine(key, { pricelistId });
                notify(
                    error instanceof Error
                        ? error.message
                        : 'No se pudo obtener el precio de la lista',
                    'error',
                    3000
                );
            }
        },
        [quoteItemFromBackend, updateLine]
    );

    const removeLine = useCallback((key: string) => {
        setCart((prev) => prev.filter((line) => line.key !== key));
    }, []);

    const clearCart = useCallback(() => {
        setCart([]);
        setOrderDiscountPct(0);
        setOrderDiscountAmount(0);
        quoteCacheRef.current.clear();
    }, []);

    return {
        cart,
        setCart,
        orderDiscountPct,
        setOrderDiscountPct,
        orderDiscountAmount,
        setOrderDiscountAmount,
        cartSubtotal,
        effectiveOrderDiscount,
        cartTotal,
        cartCount,
        cartQtyByItemId,
        cartQtyByPresentationId,
        addCartEntry,
        updateLine,
        changeLinePricelist,
        removeLine,
        clearCart,
    };
}
