import SectionHeader from "../../components/section/sectionHeader";
import WithholdingsClient from "./withholdingsClient";

const WithholdingsPage = () => {
    return (
        <div className="flex flex-col w-full h-full gap-y-2 overflow-hidden">
            <SectionHeader title="Retenciones" />
            <WithholdingsClient />
        </div>
    );
};

export default WithholdingsPage;
