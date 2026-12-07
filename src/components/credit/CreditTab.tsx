import CreditKiosk from '../../credit/CreditKiosk';

/** Legacy dashboard tab: the same service as the Desk module, for cafes that are not on a Desk plan. */
export default function CreditTab() {
  return <div className="mx-auto max-w-xl p-4"><CreditKiosk /></div>;
}
