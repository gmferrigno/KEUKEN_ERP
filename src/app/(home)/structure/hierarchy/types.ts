import {
    IFBranch,
    IFEstablishment,
    IFLogisticsCenter,
} from "@repo/api-contracts/erp";

/** Alineado al header: Empresa (home) > Sucursal (map) > Puesto (packagebox). */
export const STRUCTURE_ICONS = {
    company: "home",
    branch: "map",
    post: "packagebox",
} as const;

export type StructureKind = "company" | "branch" | "post";

export type StructureGridLevel = StructureKind;

export type StructureNode =
    | {
          kind: "company";
          id: string;
          code: string;
          name: string;
          raw: IFEstablishment;
      }
    | {
          kind: "branch";
          id: string;
          code: string;
          name: string;
          companyId: string | null;
          logisticsCenterId: string | null;
          raw: IFBranch;
      }
    | {
          kind: "post";
          id: string;
          code: string;
          name: string;
          branchId?: string | null;
          raw: IFLogisticsCenter;
      };

export const toCompanyNode = (e: IFEstablishment): StructureNode => ({
    kind: "company",
    id: e.id,
    code: e.code,
    name: e.name,
    raw: e,
});

export const toBranchNode = (b: IFBranch): StructureNode => ({
    kind: "branch",
    id: b.id,
    code: b.code,
    name: b.name,
    companyId: b.establishmentId ?? null,
    logisticsCenterId: b.logisticsCenterId ?? null,
    raw: b,
});

export const toPostNode = (
    c: IFLogisticsCenter,
    branchId?: string | null
): StructureNode => ({
    kind: "post",
    id: c.id,
    code: c.code,
    name: c.name,
    branchId: branchId ?? null,
    raw: c,
});

export const gridLevelFromNode = (
    node: StructureNode | null
): StructureGridLevel => {
    if (!node) return "company";
    if (node.kind === "company") return "branch";
    return "post";
};

export const canHaveChildren = (kind: StructureKind) => kind !== "post";

export const kindLabel = (kind: StructureKind, plural = false) => {
    if (kind === "company") return plural ? "empresas" : "empresa";
    if (kind === "branch") return plural ? "sucursales" : "sucursal";
    return plural ? "puestos" : "puesto";
};

export const kindTitle = (kind: StructureKind) => {
    if (kind === "company") return "Empresas";
    if (kind === "branch") return "Sucursales";
    return "Puestos";
};
