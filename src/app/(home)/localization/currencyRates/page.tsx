import SectionHeader from "../../components/section/sectionHeader";
import CurrencyRatesClient from "./currencyRatesClient";

const CurrencyRatesPage = () => {
    return (
        <div className="flex flex-col w-full h-full gap-y-2 overflow-hidden">
            <SectionHeader title="Tipos de cambio" />
            <CurrencyRatesClient />
        </div>
    );
};

export default CurrencyRatesPage;
