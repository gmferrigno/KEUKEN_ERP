'use client';

import { GenericTabs, type ITabItem } from '@repo/custom-components';
import { CustomerMembersList, ItemMembersList } from '@repo/domain-ui/audiences';

export const AudiencesClient = () => {
    const tabs: ITabItem[] = [
        {
            id: 'customerClusters',
            label: 'Clústeres de Clientes',
            content: <CustomerMembersList />
        },
        {
            id: 'itemClusters',
            label: 'Clústeres de Ítems',
            content: <ItemMembersList />
        }
    ];

    return (
        <GenericTabs
            tabs={tabs}
            defaultTabId="customerClusters"
            syncHash
        />
    );
};

export default AudiencesClient;
