import SectionHeader from "../../components/section/sectionHeader";
import PurchaseOrdersClient from "./purchaseOrdersClient";

const PurchaseOrdersPage = () => {
    return (
        <div className="flex flex-col w-full h-full gap-y-2 overflow-hidden">
            <SectionHeader title="Órdenes de compra" />
            <PurchaseOrdersClient />
        </div>
    );
};

export default PurchaseOrdersPage;
