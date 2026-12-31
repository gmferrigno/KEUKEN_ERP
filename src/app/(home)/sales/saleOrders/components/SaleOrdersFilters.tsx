import { useEffect, useState } from "react";
import DateBox from "devextreme-react/date-box";
import { TextBox } from "devextreme-react/text-box";
import { SelectBox } from "@repo/devextreme";
import { GenericSectionCard } from "@repo/custom-components";
import { IFCommercialPlatform, IFSaleOrdersListFilters } from "@repo/api-contracts/erp";
import { commercialPlatformsService } from "@repo/erp-services/partners/commercialPlatforms.service";
import { useAuth } from "@/contexts/AuthContext";
import { SALE_ORDER_STATES } from "@/app/lib/constants/saleOrder.constants";

interface SaleOrdersFiltersProps {
    filters: IFSaleOrdersListFilters;
    onChange: (patch: Partial<IFSaleOrdersListFilters>) => void;
}

const toStartOfDay = (value: string | number | Date): string => {
    const date = new Date(value);
    date.setHours(0, 0, 0, 0);
    return date.toISOString();
};

export default function SaleOrdersFilters({ filters, onChange }: SaleOrdersFiltersProps) {
    const { token, currentCompany } = useAuth();
    const [platforms, setPlatforms] = useState<IFCommercialPlatform[]>([]);

    useEffect(() => {
        if (!token || !currentCompany?.id) return;
        let cancelled = false;
        commercialPlatformsService
            .getAll({ limit: 500, offset: 0, companyId: currentCompany.id }, token)
            .then((res) => {
                if (!cancelled) setPlatforms(res.items);
            })
            .catch(() => {
                if (!cancelled) setPlatforms([]);
            });
        return () => {
            cancelled = true;
        };
    }, [token, currentCompany?.id]);

    return (
        <GenericSectionCard variant="subtle" className="w-full shrink-0 mb-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                <SelectBox
                    dataSource={SALE_ORDER_STATES}
                    valueExpr="id"
                    displayExpr="name"
                    value={filters.state ?? null}
                    onValueChanged={(e) => onChange({ state: e.value || undefined })}
                    placeholder="Todos los estados"
                    searchEnabled={false}
                />
                {/* El backend llama `updated_after` a este filtro, pero compara contra la fecha del pedido. */}
                <DateBox
                    type="date"
                    value={filters.updatedAfter ?? null}
                    onValueChanged={(e) =>
                        onChange({ updatedAfter: e.value ? toStartOfDay(e.value) : undefined })
                    }
                    placeholder="Pedidos desde..."
                    displayFormat="dd/MM/yyyy"
                    showClearButton
                    stylingMode="filled"
                    className="!rounded-dx"
                />
                <SelectBox
                    dataSource={platforms}
                    valueExpr="id"
                    displayExpr="name"
                    value={filters.commercialPlatformId ?? null}
                    onValueChanged={(e) => onChange({ commercialPlatformId: e.value || undefined })}
                    placeholder="Todas las plataformas"
                />
                <TextBox
                    value={filters.platformOrderId ?? ""}
                    onValueChanged={(e) =>
                        onChange({ platformOrderId: String(e.value ?? "").trim() || undefined })
                    }
                    placeholder="N° de pedido en la plataforma"
                    showClearButton
                    stylingMode="filled"
                    className="!rounded-dx"
                />
            </div>
        </GenericSectionCard>
    );
}
