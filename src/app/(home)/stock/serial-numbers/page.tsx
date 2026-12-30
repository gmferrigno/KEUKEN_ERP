import SectionHeader from "../../components/section/sectionHeader";
import SerialNumbersClient from "./index";

const SerialNumbersPage = () => {
    return (
        <div className="flex flex-col w-full h-full min-h-0 gap-2 overflow-hidden">
            <SectionHeader title="Números de Serie" />
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                <SerialNumbersClient />
            </div>
        </div>
    );
};

export default SerialNumbersPage;
