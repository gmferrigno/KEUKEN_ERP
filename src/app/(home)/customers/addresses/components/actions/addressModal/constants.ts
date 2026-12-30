import type { IFCustomerAddress } from "@repo/api-contracts/erp";
import type { AddressFormData } from "./types";

export const ADDRESS_TYPES = [
    { id: "sales", label: "Ventas" },
    { id: "delivery", label: "Entrega" },
    { id: "invoice", label: "Facturación" },
    { id: "other", label: "Otro" },
] as const;

/** Labels estables: un objeto nuevo por render hace que dxForm remonte editores. */
export const ADDRESS_FIELD_LABELS = {
    customerId: { text: "Cliente" },
    name: { text: "Nombre" },
    code: { text: "Código PDV" },
    type: { text: "Tipo" },
    active: { text: "Activo", location: "right" as const },
    street: { text: "Calle" },
    countryId: { text: "País" },
    stateId: { text: "Provincia" },
    cityId: { text: "Ciudad" },
    zip: { text: "Código postal" },
    geoLat: { text: "Latitud" },
    geoLon: { text: "Longitud" },
    deliveryAddressId: { text: "Dirección de entrega" },
    accountId: { text: "Cuenta corriente (ID)" },
    creditLimit: { text: "Límite de crédito" },
    pricelistId: { text: "Lista de precios" },
    paymentTermId: { text: "Condición de pago" },
    salesChannelId: { text: "Canal de venta (ID)" },
    commercialPlatformId: { text: "Plataforma comercial" },
    deletedAt: { text: "Fecha eliminación" },
    deletedByName: { text: "Eliminado por" },
};

export const emptyForm: AddressFormData = {
    customerId: "",
    name: "",
    code: "",
    type: ["delivery"],
    street: "",
    countryId: null,
    stateId: null,
    cityId: null,
    zip: "",
    geoLat: null,
    geoLon: null,
    active: true,
    deliveryAddressId: null,
    accountId: null,
    creditLimit: null,
    pricelistId: null,
    paymentTermId: null,
    salesChannelId: null,
    commercialPlatformId: null,
};

export const mapAddressToForm = (address: IFCustomerAddress): AddressFormData => ({
    customerId: address.customerId,
    name: address.name || "",
    code: address.code || "",
    type: address.type?.length ? address.type : ["delivery"],
    street: address.street || "",
    countryId: address.countryId,
    stateId: address.stateId,
    cityId: address.cityId,
    zip: address.zip || "",
    geoLat: address.geoLat,
    geoLon: address.geoLon,
    active: address.active ?? true,
    deliveryAddressId: address.deliveryAddressId ?? null,
    accountId: address.accountId ?? null,
    creditLimit: address.creditLimit ?? null,
    pricelistId: address.pricelistId ?? null,
    paymentTermId: address.paymentTermId ?? null,
    salesChannelId: address.salesChannelId ?? null,
    commercialPlatformId: address.commercialPlatformId ?? null,
});

/** Ventas exige dirección de entrega, salvo que esta misma dirección también sea de entrega. */
export const needsExternalDeliveryAddress = (types: string[] | null | undefined) =>
    Array.isArray(types) && types.includes("sales") && !types.includes("delivery");
