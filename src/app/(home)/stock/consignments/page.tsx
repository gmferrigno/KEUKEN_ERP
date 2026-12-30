import ConsignmentsClient from "./";
import SectionHeader from "../../components/section/sectionHeader";

const ConsignmentsPage = () => {
    return (
        <div className="flex flex-col w-full h-full min-h-0 gap-2 overflow-hidden">
            <SectionHeader title="Consignaciones" />
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                <ConsignmentsClient />
            </div>
        </div>
    );
};

export default ConsignmentsPage;
