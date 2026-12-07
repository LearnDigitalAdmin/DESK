import { Page } from "../../ui";
import CreditKiosk from "../../../credit/CreditKiosk";

export default function CreditScreen() {
  return (
    <Page title="Credit report" subtitle="For a tenant who is present. Available to every desk, and to cafes that are not on a Desk plan, from the Credit report tab.">
      <CreditKiosk />
    </Page>
  );
}
