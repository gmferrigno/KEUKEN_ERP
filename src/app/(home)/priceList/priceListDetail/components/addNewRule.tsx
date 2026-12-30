'use client';

import { priceListsService } from '@repo/erp-services/priceLists/priceLists.service';
import { pricesService } from '@repo/erp-services/priceLists/prices.service';
import { presentationsService } from '@repo/erp-services/product_services/presentations.service';
import {
    IFPresentation,
    IFPriceListItemCreate,
    IFReferencePeek,
} from '@repo/api-contracts/erp';
import { useAuth } from '@/contexts/AuthContext';
import { Button, SelectBox } from '@repo/devextreme';
import { NumberBox } from 'devextreme-react/number-box';
import { Popup } from 'devextreme-react/popup';
import notify from 'devextreme/ui/notify';
import { useEffect, useState } from 'react';
import { ensureCatalog, useCatalogPackagingLevels } from '@repo/store';
import ProductOptionsSelect from '@repo/domain-ui/products/shared/components/ProductOptionsSelect';
import ItemOptionsSelect from '@repo/domain-ui/products/shared/components/ItemOptionsSelect';
import { formatPrice } from '@/app/lib/utils/prittier';

interface AddNewRuleProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
    pricelistId: string;
    pricelistOperation?: string | null;
    referencePricelistId?: string | null;
    queueInBulk?: boolean;
    onQueueRule?: (rule: IFPriceListItemCreate, summaryLabel: string) => void;
    initialData?: {
        productId: string;
        priceTarget: number;
    };
}

const FIXED_DEFAULT_OPERATIONS = new Set(['offer', 'fixed', 'reference']);

export default function AddNewRule({
    isOpen,
    onClose,
    onSuccess,
    pricelistId,
    pricelistOperation,
    referencePricelistId,
    queueInBulk = false,
    onQueueRule,
    initialData,
}: AddNewRuleProps) {
    const { token, currentCompany } = useAuth();
    const packagingLevels = useCatalogPackagingLevels();

    const [productId, setProductId] = useState('');
    const [productLabel, setProductLabel] = useState('');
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

    const opLower = (pricelistOperation || '').toLowerCase();
    const isSaleList = opLower === 'sale';

    useEffect(() => {
        if (isOpen) {
            setProductId(initialData?.productId || '');
            setProductLabel('');
            setItemId('');
            setItemLabel('');
            setBreakpointMode('packaging');
            setBreakpointPackagingLevelCode('UNIDAD');
            setBreakpointPresentationId('');
            setPresentations([]);
            const defaultBase: 'fixed' | 'cost' =
                initialData?.priceTarget && initialData.priceTarget > 0
                    ? 'fixed'
                    : FIXED_DEFAULT_OPERATIONS.has(opLower)
                      ? 'fixed'
                      : 'cost';
            setBase(defaultBase);
            setPriceTarget(initialData?.priceTarget || 0);
            setMarginOverCost(0);
            setMaxDiscountPct(null);
            setPayoutPercent(null);
            setPayoutBaseCap(null);
            setRefPeek(null);
            void ensureCatalog('packagingLevels').catch(console.error);
        }
    }, [isOpen, initialData, opLower]);

    useEffect(() => {
        if (!isOpen || !token || !itemId) {
            setPresentations([]);
            setBreakpointMode('packaging');
            setBreakpointPresentationId('');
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
    }, [isOpen, token, itemId, currentCompany?.id]);

    useEffect(() => {
        if (!isOpen || !token || !isSaleList || !referencePricelistId || !itemId) {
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
                if (!loading) {
                    onClose();
                }
            }}
            dragEnabled={false}
            hideOnOutsideClick={!loading}
            showCloseButton={!loading}
            showTitle={true}
            title={queueInBulk ? 'Añadir Regla al Lote (Bulk)' : 'Añadir Nueva Regla'}
            width={620}
            height="auto"
            className="rounded-dx"
        >
            <div className="flex flex-col gap-4 p-2 max-h-[78vh] overflow-y-auto custom-scrollbar">
                <div className="flex flex-col gap-2">
                    <label className="text-sm font-medium text-main/80">
                        Producto *
                    </label>
                    <ProductOptionsSelect
                        token={token}
                        companyId={currentCompany?.id}
                        value={productId || null}
                        onValueChanged={(e) => {
                            if (!e.event) return;
                            setProductId(e.value ? String(e.value) : '');
                            const selectedItem = e.component?.option?.('selectedItem');
                            setProductLabel(selectedItem?.label || '');
                            setItemId('');
                            setItemLabel('');
                        }}
                        placeholder="Seleccione un producto..."
                        readOnly={!!initialData?.productId}
                        dropDownOptions={{
                            wrapperAttr: { class: 'popup-menu-container' },
                        }}
                        width="100%"
                    />
                </div>

                <div className="flex flex-col gap-2">
                    <label className="text-sm font-medium text-main/80">
                        Item (Opcional)
                    </label>
                    <ItemOptionsSelect
                        token={token}
                        companyId={currentCompany?.id}
                        productId={productId || null}
                        value={itemId || null}
                        onValueChanged={(e) => {
                            if (!e.event) return;
                            setItemId(e.value ? String(e.value) : '');
                            const selectedItem = e.component?.option?.('selectedItem');
                            setItemLabel(selectedItem?.label || '');
                        }}
                        placeholder="Vacío = regla para todo el producto"
                        disabled={!productId}
                        showClearButton
                        dropDownOptions={{
                            wrapperAttr: { class: 'popup-menu-container' },
                        }}
                        width="100%"
                    />
                </div>

                <div className="grid grid-cols-2 gap-4">
                    {itemId && presentations.length > 0 && (
                        <div className="flex flex-col gap-2 col-span-2">
                            <label className="text-sm font-medium text-main/80">
                                Tipo de Breakpoint
                            </label>
                            <SelectBox
                                items={[
                                    { id: 'packaging', name: 'Nivel de Empaque' },
                                    { id: 'presentation', name: 'Presentación específica' },
                                ]}
                                valueExpr="id"
                                displayExpr="name"
                                value={breakpointMode}
                                onValueChanged={(e) =>
                                    setBreakpointMode(e.value || 'packaging')
                                }
                                stylingMode="filled"
                                dropDownOptions={{
                                    wrapperAttr: { class: 'popup-menu-container' },
                                }}
                                width="100%"
                            />
                        </div>
                    )}

                    {breakpointMode === 'presentation' && itemId ? (
                        <div className="flex flex-col gap-2">
                            <label className="text-sm font-medium text-main/80">
                                Presentación (Breakpoint) *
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
                                    wrapperAttr: { class: 'popup-menu-container' },
                                }}
                                width="100%"
                            />
                        </div>
                    ) : (
                        <div className="flex flex-col gap-2">
                            <label className="text-sm font-medium text-main/80">
                                Nivel de Empaque (Breakpoint) *
                            </label>
                            <SelectBox
                                items={packagingLevels}
                                valueExpr="code"
                                displayExpr="name"
                                value={breakpointPackagingLevelCode}
                                onValueChanged={(e) =>
                                    setBreakpointPackagingLevelCode(e.value || 'UNIDAD')
                                }
                                placeholder="Seleccione un nivel..."
                                searchEnabled={true}
                                stylingMode="filled"
                                dropDownOptions={{
                                    wrapperAttr: { class: 'popup-menu-container' },
                                }}
                                width="100%"
                            />
                        </div>
                    )}

                    <div className="flex flex-col gap-2">
                        <label className="text-sm font-medium text-main/80">
                            Base de Cálculo *
                        </label>
                        <SelectBox
                            items={[
                                { id: 'fixed', name: 'Precio Fijo (Fixed)' },
                                { id: 'cost', name: 'Margen sobre Costo' },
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
                                Precio Neto Objetivo *
                            </label>
                            <NumberBox
                                value={priceTarget}
                                onValueChanged={(e) => setPriceTarget(Number(e.value) || 0)}
                                min={0}
                                format="#,##0.00"
                                stylingMode="filled"
                                width="100%"
                            />
                        </div>
                    ) : (
                        <div className="flex flex-col gap-2">
                            <label className="text-sm font-medium text-main/80">
                                Margen sobre Costo (%) *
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
                            Dto. Máx. Override (%)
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
                            GAP Payout (fracción 0–1)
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
                            placeholder="Opcional (ej: 0.10)"
                            stylingMode="filled"
                            width="100%"
                        />
                    </div>

                    <div className="flex flex-col gap-2">
                        <label className="text-sm font-medium text-main/80">
                            GAP Tope Base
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
                            placeholder="0 = sin tope"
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

                <div className="flex justify-end gap-2 mt-4 pt-4 border-t border-main/10">
                    <Button
                        text="Cancelar"
                        stylingMode="text"
                        onClick={onClose}
                        disabled={loading}
                    />
                    <Button
                        text={
                            loading
                                ? 'Guardando...'
                                : queueInBulk
                                  ? 'Agregar al Lote'
                                  : 'Crear Regla'
                        }
                        type="default"
                        stylingMode="contained"
                        onClick={handleCreate}
                        disabled={loading}
                        className="!bg-focus-300 !text-variant"
                    />
                </div>
            </div>
        </Popup>
    );
}
