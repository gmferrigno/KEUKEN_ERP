import type { IFCustomerAddress, IFCustomerAddressCreate } from "@repo/api-contracts/erp";
import type { MutableRefObject, RefObject } from "react";

export type AddressModalMode = "create" | "edit" | "view";

export type AddressInitialLocation = {
    countryId?: string | null;
    stateId?: string | null;
    cityId?: string | null;
    zip?: string | null;
};

export type AddressFormData = {
    customerId: string;
    name: string;
    code: string;
    type: string[];
    street: string;
    countryId: string | null;
    stateId: string | null;
    cityId: string | null;
    zip: string;
    geoLat: number | null;
    geoLon: number | null;
    active: boolean;
    deliveryAddressId: string | null;
    accountId: string | null;
    creditLimit: string | number | null;
    pricelistId: string | null;
    paymentTermId: string | null;
    salesChannelId: string | null;
    commercialPlatformId: string | null;
};

export type AddressDeliveryOption = { id: string; label: string };

export type AddressModalProps = {
    isOpen: boolean;
    onClose: () => void;
    /** Limpieza post-animación (selected row, etc.). */
    onHidden?: () => void;
    onSuccess?: () => void;
    /** create | edit | view. Si no se pasa: edit cuando hay addressId, si no create. */
    mode?: AddressModalMode;
    addressId?: string | null;
    customerId?: string | null;
    customerLabel?: string | null;
    /** Datos de la fila del grid (fallback mientras carga GET by id / si falla el fetch). */
    initialData?: IFCustomerAddress | null;
    /** Renderiza solo el formulario (sin Popup/toolbar). Para wizards. */
    embedded?: boolean;
    /** Tipos iniciales al crear (p. ej. primera dirección del cliente). */
    defaultType?: string[];
    /** País/provincia/ciudad precargados (p. ej. heredados del cliente). */
    initialLocation?: AddressInitialLocation | null;
    /** Datos iniciales de un borrador (p. ej. editar dirección pendiente en wizard). */
    seedData?: Partial<IFCustomerAddressCreate> | null;
    /** Opciones extra de entrega (p. ej. direcciones pendientes del wizard). */
    extraDeliveryOptions?: AddressDeliveryOption[];
    /** Notifica cambios de tipo (wizard: aviso de entrega faltante). */
    onTypesChange?: (types: string[]) => void;
};

export type AddressModalHandle = {
    submit: () => Promise<boolean>;
    /** Valida y devuelve el payload de creación sin llamar a la API. */
    getValidatedCreateData: () => Promise<IFCustomerAddressCreate | null>;
    /** True si el formulario no tiene datos relevantes cargados. */
    isBlank: () => boolean;
};

/** Props comunes a secciones que viven como nested config de dxForm. */
export type AddressFormSectionShared = {
    isView: boolean;
    formRef: RefObject<any>;
};

export type AddressEditorRef = MutableRefObject<any>;
export type AddressListRef<T> = MutableRefObject<T[]>;
