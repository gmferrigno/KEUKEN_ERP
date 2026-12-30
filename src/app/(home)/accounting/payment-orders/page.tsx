import SectionHeader from "../../components/section/sectionHeader";
import PaymentOrdersClient from "./paymentOrdersClient";

const PaymentOrdersPage = () => {
    return (
        <div className="flex flex-col w-full h-full gap-y-2 overflow-hidden">
            <SectionHeader title="Órdenes de pago" />
            <PaymentOrdersClient />
        </div>
    );
};

export default PaymentOrdersPage;
