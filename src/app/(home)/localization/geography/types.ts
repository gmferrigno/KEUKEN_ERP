import { IFCitie, IFCountry, IFState } from "@repo/api-contracts/erp";

export type GeoKind = "country" | "state" | "city";

export type GeoNode =
    | {
          kind: "country";
          id: string;
          code: string;
          name: string;
          raw: IFCountry;
      }
    | {
          kind: "state";
          id: string;
          code: string;
          name: string;
          countryId: string;
          countryCode: string;
          raw: IFState;
      }
    | {
          kind: "city";
          id: string;
          code: string;
          name: string;
          stateId: string;
          countryCode: string;
          raw: IFCitie;
      };

export const toCountryNode = (c: IFCountry): GeoNode => ({
    kind: "country",
    id: c.id,
    code: c.code,
    name: c.name,
    raw: c,
});

export const toStateNode = (s: IFState): GeoNode => ({
    kind: "state",
    id: s.id,
    code: s.code,
    name: s.name,
    countryId: s.countryId,
    countryCode: s.countryCode,
    raw: s,
});

export const toCityNode = (c: IFCitie): GeoNode => ({
    kind: "city",
    id: c.id,
    code: c.code,
    name: c.name,
    stateId: c.stateId,
    countryCode: c.countryCode,
    raw: c,
});
