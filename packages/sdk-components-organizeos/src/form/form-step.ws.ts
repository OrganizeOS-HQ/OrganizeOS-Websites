import { BoxIcon } from "@webstudio-is/icons/svg";
import type { WsComponentMeta } from "@webstudio-is/sdk";

export const meta: WsComponentMeta = {
  category: "hidden",
  label: "Form Step",
  icon: BoxIcon,
  contentModel: {
    category: "none",
    children: ["instance"],
  },
  // Lays out as if absent: its Fields and button sit in the parent's layout.
  presetStyle: {
    div: [
      {
        property: "display",
        value: { type: "keyword", value: "contents" },
      },
    ],
  },
  initialProps: ["id", "class"],
  props: {
    // Which step it is: the number 2 is step 2, anything else step 1. Drawn
    // by no Settings row: the root's Steps row writes it.
    step: {
      type: "number",
      control: "number",
      required: false,
      label: "Step",
    },
  },
};
