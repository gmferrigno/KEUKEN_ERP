import SectionHeader from "../components/section/sectionHeader";
import StructureClient from "./hierarchy/structureClient";

export default function StructurePage() {
    return (
        <div className="flex flex-col w-full h-full min-h-0 gap-2 overflow-hidden">
            <SectionHeader title="Jerarquía" />
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                <StructureClient />
            </div>
        </div>
    );
}
