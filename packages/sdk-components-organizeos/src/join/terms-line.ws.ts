import { TextIcon } from "@webstudio-is/icons/svg";
import type { WsComponentMeta } from "@webstudio-is/sdk";
import { p } from "@webstudio-is/sdk/normalize.css";

// No props and no children: the sentence and its links are the package's
// own. The designer styles the line.
export const meta: WsComponentMeta = {
  category: "hidden",
  label: "Terms",
  icon: TextIcon,
  contentModel: {
    category: "none",
    children: [],
  },
  presetStyle: { p },
  initialProps: ["id", "class"],
};
