import SectionHeader from "../../components/section/sectionHeader";
import PriceSegmentsClient from "./priceSegmentsClient";

const PriceSegmentsPage = () => {
    return (
        <div className="flex flex-col w-full h-full gap-y-2 overflow-hidden">
            <SectionHeader title="Segmentos de Precio" />
            <PriceSegmentsClient />
        </div>
    );
};

export default PriceSegmentsPage;
