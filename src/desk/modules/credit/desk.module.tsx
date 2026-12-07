import { lazy } from "react";
import { Award } from "lucide-react";
import { defineDeskModule } from "../../core/registry";

// eslint-disable-next-line react-refresh/only-export-components
export default defineDeskModule({
  path: "credit", label: "Credit report", description: "Help a tenant get their own signed rent credit report (KES 200), checked by a code sent to their phone.",
  icon: Award, order: 76, component: lazy(() => import("./CreditScreen")),
});
