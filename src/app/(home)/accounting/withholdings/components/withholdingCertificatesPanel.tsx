"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TextBox } from "devextreme-react/text-box";
import {
    Button,
    SelectBox,
    GenericDataGrid,
    IGenericDataGridColumn,
} from "@repo/devextreme";
import CustomStore from "devextreme/data/custom_store";
import notify from "devextreme/ui/notify";
import { useAuth } from "@/contexts/AuthContext";
import {
    IFJurisdiction,
    IFTaxAuthority,
    IFWithholdingCertificate,
} from "@repo/api-contracts/erp";
import { withholdingsService } from "@repo/erp-services/accountant/withholdings.service";
import { localizationService } from "@repo/erp-services/localization.service";
import { mapError } from "../lib/withholdingFields";

/** Consulta de certificados de retención emitidos. */
export default function WithholdingCertificatesPanel() {
    const { token, currentCompany } = useAuth();
    const gridRef = useRef<any>(null);
    const [authorities, setAuthorities] = useState<IFTaxAuthority[]>([]);
    const [jurisdictions, setJurisdictions] = useState<IFJurisdiction[]>([]);
    const [authorityId, setAuthorityId] = useState<string | undefined>();
    const [jurisdictionId, setJurisdictionId] = useState<string | undefined>();
    const [paymentOrderId, setPaymentOrderId] = useState("");
    const [refreshVersion, setRefreshVersion] = useState(0);

    const countryCode =
        (currentCompany as { countryCode?: string; country_code?: string } | null)
            ?.countryCode ||
        (currentCompany as { countryCode?: string; country_code?: string } | null)
            ?.country_code ||
        "AR";

    useEffect(() => {
        if (!token || !currentCompany?.id) return;
        void Promise.all([
            localizationService
                .getTaxAuthorities({ countryCode }, token, currentCompany.id)
                .catch(() => []),
            localizationService
                .getJurisdictions({ countryCode }, token, currentCompany.id)
                .catch(() => []),
        ]).then(([auths, juris]) => {
            setAuthorities(auths);
            setJurisdictions(juris);
        });
    }, [token, currentCompany?.id, countryCode]);

    const authorityLabel = (item: IFTaxAuthority) =>
        item ? `${item.code} · ${item.name}` : "";
    const jurisdictionLabel = (item: IFJurisdiction) =>
        item ? `${item.code} · ${item.name}` : "";

    const bump = useCallback(() => {
        setRefreshVersion((v) => v + 1);
        gridRef.current?.refresh?.() ?? gridRef.current?.instance?.()?.refresh?.();
    }, []);

    const dataSource = useMemo(
        () =>
            new CustomStore({
                key: "id",
                load: async (loadOptions: any) => {
                    if (!token || !currentCompany?.id) return { data: [], totalCount: 0 };
                    void refreshVersion;
                    try {
                        const res = await withholdingsService.getCertificates(
                            {
                                authorityId,
                                jurisdictionId,
                                paymentOrderId: paymentOrderId.trim() || undefined,
                                limit: loadOptions.take || 50,
                                offset: loadOptions.skip || 0,
                            },
                            token,
                            currentCompany.id
                        );
                        return {
                            data: res.items || [],
                            totalCount: res.total ?? res.items?.length ?? 0,
                        };
                    } catch (error) {
                        notify(
                            mapError(error, "No se pudieron cargar los certificados"),
                            "error",
                            3500
                        );
                        return { data: [], totalCount: 0 };
                    }
                },
            }),
        [
            token,
            currentCompany?.id,
            authorityId,
            jurisdictionId,
            paymentOrderId,
            refreshVersion,
        ]
    );

    const columns: IGenericDataGridColumn[] = useMemo(
        () => [
            {
                dataField: "certificateNumber",
                caption: "Nº certificado",
                width: 140,
            },
            {
                dataField: "authorityCode",
                caption: "Autoridad",
                width: 110,
                calculateCellValue: (row: IFWithholdingCertificate) =>
                    row.authorityCode ||
                    authorities.find((a) => a.id === row.authorityId)?.code ||
                    "—",
            },
            {
                dataField: "jurisdictionCode",
                caption: "Jurisdicción",
                width: 120,
                calculateCellValue: (row: IFWithholdingCertificate) =>
                    row.jurisdictionCode ||
                    jurisdictions.find((j) => j.id === row.jurisdictionId)?.code ||
                    "—",
            },
            { dataField: "amount", caption: "Monto", width: 110, dataType: "number" },
            { dataField: "state", caption: "Estado", width: 110 },
            {
                dataField: "issuedAt",
                caption: "Emitido",
                width: 150,
                dataType: "datetime",
            },
            { dataField: "paymentOrderId", caption: "Orden de pago", width: 160 },
            { dataField: "supplierId", caption: "Proveedor", width: 160 },
            { dataField: "documentId", caption: "Documento", width: 160 },
            { dataField: "withholdingTaxId", caption: "Regla", width: 160 },
        ],
        [authorities, jurisdictions]
    );

    return (
        <div className="flex flex-col w-full h-full min-h-0 gap-2 p-1">
            <div className="flex flex-wrap items-end gap-2 shrink-0">
                <div className="flex flex-col gap-1 min-w-[200px]">
                    <label className="text-xs text-main/60">Autoridad</label>
                    <SelectBox
                        dataSource={authorities}
                        valueExpr="id"
                        displayExpr={authorityLabel}
                        searchExpr={["code", "name"]}
                        value={authorityId ?? null}
                        onValueChanged={(e) => {
                            if (!e.event) return;
                            setAuthorityId(e.value ? String(e.value) : undefined);
                            bump();
                        }}
                        searchEnabled
                        showClearButton
                        stylingMode="filled"
                        dropDownOptions={{
                            wrapperAttr: { class: "popup-menu-container" },
                        }}
                    />
                </div>
                <div className="flex flex-col gap-1 min-w-[200px]">
                    <label className="text-xs text-main/60">Jurisdicción</label>
                    <SelectBox
                        dataSource={jurisdictions}
                        valueExpr="id"
                        displayExpr={jurisdictionLabel}
                        searchExpr={["code", "name"]}
                        value={jurisdictionId ?? null}
                        onValueChanged={(e) => {
                            if (!e.event) return;
                            setJurisdictionId(e.value ? String(e.value) : undefined);
                            bump();
                        }}
                        searchEnabled
                        showClearButton
                        stylingMode="filled"
                        dropDownOptions={{
                            wrapperAttr: { class: "popup-menu-container" },
                        }}
                    />
                </div>
                <div className="flex flex-col gap-1 min-w-[180px]">
                    <label className="text-xs text-main/60">Orden de pago</label>
                    <TextBox
                        value={paymentOrderId}
                        onValueChanged={(e) =>
                            setPaymentOrderId(String(e.value ?? ""))
                        }
                        onEnterKey={() => bump()}
                        stylingMode="filled"
                    />
                </div>
                <Button
                    text="Buscar"
                    stylingMode="outlined"
                    onClick={() => bump()}
                />
            </div>

            <div className="flex-1 min-h-0">
                <GenericDataGrid
                    ref={gridRef}
                    gridId="withholding-certificates-grid"
                    keyExpr="id"
                    dataSource={dataSource}
                    remoteOperations={true}
                    columns={columns}
                    export={{ enabled: true, fileName: "CertificadosRetencion" }}
                />
            </div>
        </div>
    );
}
