import SectionHeader from "../../components/section/sectionHeader";
import GeographyClient from "../geography/geographyClient";

const CountriesPage = () => {
    return (
        <div className="flex flex-col w-full h-full min-h-0 gap-2 overflow-hidden">
            <SectionHeader title="Ubicaciones" />
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                <GeographyClient />
            </div>
        </div>
    );
};

export default CountriesPage;
