import SectionHeader from '../../components/section/sectionHeader';
import DiscountDefinitionsClient from './index';

const DiscountDefinitionsPage = () => {
    return (
        <div className="flex flex-col w-full h-full gap-y-2 overflow-hidden">
            <SectionHeader title="Definiciones de Descuento" />
            <DiscountDefinitionsClient />
        </div>
    );
};

export default DiscountDefinitionsPage;
