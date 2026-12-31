import type { IFTaxCreate } from "@repo/api-contracts/erp";
import type { RefObject } from "react";

export type TaxModalMode = "create" | "edit" | "view";

export type TaxFormData = IFTaxCreate;

export type TaxAccountOption = {
    id: string;
    displayLabel: string;
};

export type TaxAuthoritySchemeOption = {
    id: string;
    displayLabel: string;
};

export type TaxFormSectionShared = {
    isView: boolean;
    formRef: RefObject<any>;
};
