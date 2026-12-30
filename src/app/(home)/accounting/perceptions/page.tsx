import SectionHeader from "../../components/section/sectionHeader";
import PerceptionsClient from "./perceptionsClient";

const PerceptionsPage = () => {
    return (
        <div className="flex flex-col w-full h-full gap-y-2 overflow-hidden">
            <SectionHeader title="Percepciones" />
            <PerceptionsClient />
        </div>
    );
};

export default PerceptionsPage;
