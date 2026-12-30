import SectionHeader from "../../components/section/sectionHeader";
import MetadataCatalogClient from "@repo/domain-ui/products/metadataCatalog";

const MetadataPage = () => {
    return (
        <div className="flex flex-col w-full h-full gap-y-2 overflow-hidden">
            <SectionHeader title="Catálogo de Metadatos" />
            <MetadataCatalogClient />
        </div>
    );
};

export default MetadataPage;
