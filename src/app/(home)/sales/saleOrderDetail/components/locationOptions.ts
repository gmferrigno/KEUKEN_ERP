import CustomStore from "devextreme/data/custom_store";
import DataSource from "devextreme/data/data_source";
import { IFOptionItem } from "@repo/api-contracts/erp";
import { locationService } from "@repo/erp-services/warehouse/locations.service";

export const createLocationsDataSource = (token: string) => {
    const loaded = new Map<string, IFOptionItem>();
    return new DataSource({
        paginate: true,
        pageSize: 50,
        store: new CustomStore({
            key: "id",
            load: async (loadOptions) => {
                const res = await locationService.getOptions(
                    {
                        q: loadOptions.searchValue || undefined,
                        limit: loadOptions.take || 50,
                        offset: loadOptions.skip || 0,
                    },
                    token
                );
                res.items.forEach((item) => loaded.set(item.id, item));
                return { data: res.items, totalCount: res.metadata.totalItems };
            },
            byKey: async (key) => loaded.get(key) ?? { id: key, label: key },
        }),
    });
};

export const getLocationLabel = (item: IFOptionItem | null) =>
    item ? (item.code && item.code !== item.label ? `${item.code} - ${item.label}` : item.label) : "";
