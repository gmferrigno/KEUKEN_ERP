export const PRICELIST_OPERATION_OPTIONS = [
    { id: 'sale', name: 'Venta' },
    { id: 'buy', name: 'Compra' }
];

export const PRICELIST_OPERATION_LABELS: Record<string, string> = {
    cost: 'Costo',
    sale: 'Venta',
    offer: 'Oferta',
    fixed: 'Fija',
    negotiable: 'Negociable',
    volume: 'Por Volumen',
    reference: 'Referencia (PVP)',
    buy: 'Compra',
};

export const LIST_TYPE_OPERATION_OPTIONS = [
    { id: 'cost', name: 'Costo' },
    { id: 'sale', name: 'Venta' },
    { id: 'offer', name: 'Oferta' },
    { id: 'fixed', name: 'Fija' },
    { id: 'negotiable', name: 'Negociable' },
    { id: 'volume', name: 'Por Volumen' },
    { id: 'reference', name: 'Referencia (PVP)' },
];

export const LIST_TYPE_OPERATION_LABELS: Record<string, string> = {
    cost: 'Costo',
    sale: 'Venta',
    offer: 'Oferta',
    fixed: 'Fija',
    negotiable: 'Negociable',
    volume: 'Por Volumen',
    reference: 'Referencia (PVP)',
};

export const ROUNDING_METHOD_OPTIONS = [
    { id: 'HALF_UP', name: 'Redondeo comercial (HALF_UP)' },
    { id: 'UP', name: 'Hacia arriba (UP)' },
    { id: 'DOWN', name: 'Hacia abajo (DOWN)' },
    { id: 'CHARM_BAND', name: 'Precio psicológico (CHARM_BAND)' },
];

export const DISCOUNT_DISPLAY_SCOPE_OPTIONS = [
    { id: 'line', name: 'En línea' },
    { id: 'footer', name: 'En pie de comprobante' },
];

