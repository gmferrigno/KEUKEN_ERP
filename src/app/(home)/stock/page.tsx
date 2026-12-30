'use client';

import SectionHeader from "../components/section/sectionHeader";
import StockTabs from "./components/stockTabs";

const Stock = () => {

    return (
        <div className="flex flex-col w-full h-full min-h-0 gap-2 overflow-hidden">
            <SectionHeader title="Stock" />
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                <StockTabs />
            </div>
        </div>
    );
};

export default Stock;