import type { TaxFormData } from "./types";
import type { IFTax } from "@repo/api-contracts/erp";
import {
    TAX_AMOUNT_TYPE_OPTIONS,
    TAX_BASE_CALCULATION_OPTIONS,
    TAX_NOMINAL_BASIS_OPTIONS,
    TAX_RATE_STORAGE_OPTIONS,
    TAX_SCOPE_OPTIONS,
    TAX_USE_OPTIONS,
} from "@/app/lib/constants/accounting.constants";

/** Labels estables: recrear `{ text }` en cada render remonta editores DX. */
export const TAX_FIELD_LABELS = {
    name: { text: "Nombre" },
    amountType: { text: "Tipo de importe" },
    amount: { text: "Valor / alícuota" },
    typeTaxUse: { text: "Aplicación / uso" },
    minAmount: { text: "Importe mínimo" },
    rateStorage: { text: "Almacenamiento de tasa" },
    nominalBasis: { text: "Base nominal" },
    baseCalculation: { text: "Base de cálculo" },
    taxScope: { text: "Ámbito del impuesto" },
    accountDebitId: { text: "Cuenta de débito" },
    accountCreditId: { text: "Cuenta de crédito" },
    taxAuthoritySchemeId: { text: "Esquema autoridad de impuesto" },
} as const;

export const TAX_SELECT_OPTIONS = {
    amountType: TAX_AMOUNT_TYPE_OPTIONS,
    typeTaxUse: TAX_USE_OPTIONS,
    rateStorage: TAX_RATE_STORAGE_OPTIONS,
    nominalBasis: TAX_NOMINAL_BASIS_OPTIONS,
    baseCalculation: TAX_BASE_CALCULATION_OPTIONS,
    taxScope: TAX_SCOPE_OPTIONS,
} as const;

export const emptyTaxForm = (): TaxFormData => ({
    name: "",
    amount: 0,
    amountType: "percent",
    rateStorage: "effective",
    nominalBasis: "exclusive",
    baseCalculation: "net",
    taxScope: "line",
    typeTaxUse: "sale",
    isVariable: false,
    isInternalTax: false,
    minAmount: 0,
    accountDebitId: null,
    accountCreditId: null,
    taxAuthoritySchemeId: null,
    countryTaxSchemeId: null,
    active: true,
});

export const mapTaxToForm = (tax: IFTax): TaxFormData => ({
    name: tax.name,
    amount: tax.amount,
    amountType: tax.amountType,
    rateStorage: tax.rateStorage,
    nominalBasis: tax.nominalBasis,
    baseCalculation: tax.baseCalculation,
    taxScope: tax.taxScope,
    typeTaxUse: tax.typeTaxUse,
    isVariable: tax.isVariable,
    isInternalTax: tax.isInternalTax,
    minAmount: tax.minAmount,
    accountDebitId: tax.accountDebitId,
    accountCreditId: tax.accountCreditId,
    taxAuthoritySchemeId: tax.taxAuthoritySchemeId,
    countryTaxSchemeId: tax.countryTaxSchemeId ?? null,
    active: tax.active,
});
