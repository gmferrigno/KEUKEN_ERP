import SectionHeader from "../../components/section/sectionHeader";
import CollectionReceiptsClient from "./collectionReceiptsClient";

const CollectionReceiptsPage = () => {
    return (
        <div className="flex flex-col w-full h-full gap-y-2 overflow-hidden">
            <SectionHeader title="Recibos de cobro" />
            <CollectionReceiptsClient />
        </div>
    );
};

export default CollectionReceiptsPage;
