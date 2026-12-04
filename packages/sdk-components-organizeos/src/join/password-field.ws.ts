import { LockIcon } from "@webstudio-is/icons/svg";
import type { WsComponentMeta } from "@webstudio-is/sdk";
import { div } from "@webstudio-is/sdk/normalize.css";
import { organizeos } from "../shared/meta";

// No props: the Password Field is fixed to `password`, and no row can point
// it at another field.
export const meta: WsComponentMeta = {
  category: "hidden",
  label: "Password Field",
  icon: LockIcon,
  contentModel: {
    category: "none",
    children: ["instance"],
    descendants: [
      organizeos.FieldLabel,
      organizeos.FieldInput,
      organizeos.FieldMessage,
    ],
  },
  presetStyle: { div },
  initialProps: ["id", "class"],
};
