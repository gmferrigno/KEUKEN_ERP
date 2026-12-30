import SectionHeader from "../../components/section/sectionHeader";
import CurrentAccountsClient from "./currentAccountsClient";

const CurrentAccountsPage = () => {
    return (
        <div className="flex flex-col w-full h-full gap-y-2 overflow-hidden">
            <SectionHeader title="Cuenta corriente" />
            <CurrentAccountsClient />
        </div>
    );
};

export default CurrentAccountsPage;
