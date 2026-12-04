import { lazy } from "react";
import { Building2 } from "lucide-react";
import { defineDeskModule } from "../../core/registry";

// eslint-disable-next-line react-refresh/only-export-components
export default defineDeskModule({
  path: "team", label: "Offices & staff", description: "Set up a Plot Yangu account's offices and staff during onboarding.",
  icon: Building2, order: 45, component: lazy(() => import("./TeamScreen")),
});
