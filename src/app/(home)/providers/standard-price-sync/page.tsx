import SectionHeader from "../../components/section/sectionHeader";
import StandardPriceSyncClient from "./standardPriceSyncClient";

const StandardPriceSyncPage = () => {
    return (
        <div className="flex flex-col w-full h-full gap-y-2 overflow-hidden">
            <SectionHeader title="Sincronización de Costos" />
            <StandardPriceSyncClient />
        </div>
    );
};

export default StandardPriceSyncPage;
