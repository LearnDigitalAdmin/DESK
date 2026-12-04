import { lazy } from "react";
import { BadgeCheck } from "lucide-react";
import { defineDeskModule } from "../../core/registry";

// eslint-disable-next-line react-refresh/only-export-components
export default defineDeskModule({
  path: "verify", label: "Verify receipt", description: "Check that a Plot Yangu rent receipt is genuine, from its PYR- code.",
  icon: BadgeCheck, order: 75, component: lazy(() => import("./VerifyScreen")),
});
