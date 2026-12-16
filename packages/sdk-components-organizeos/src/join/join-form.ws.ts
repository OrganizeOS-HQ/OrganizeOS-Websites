import { FormIcon } from "@webstudio-is/icons/svg";
import type { WsComponentMeta } from "@webstudio-is/sdk";
import { form } from "@webstudio-is/sdk/normalize.css";
import { organizeos } from "../shared/meta";
import { joinFormStates } from "./states";

export const meta: WsComponentMeta = {
  category: "hidden",
  label: "Join Form",
  description: "Member signups through a membership form",
  icon: FormIcon,
  contentModel: {
    category: "instance",
    children: ["instance"],
    descendants: [
      organizeos.Field,
      organizeos.PasswordField,
      organizeos.TermsLine,
      organizeos.SubmitButton,
      organizeos.FormStep,
    ],
  },
  presetStyle: { form },
  // Builder-only: the Settings rows read Form, Steps, State, Fields and After
  // submit, as the Signup Form's. A published site never reads it.
  initialProps: [
    "id",
    "class",
    "record",
    "step",
    "state",
    "data",
    "action",
    "actionPage",
  ],
  props: {
    record: {
      type: "string",
      control: "text",
      required: false,
      label: "Form",
    },
    data: {
      type: "json",
      control: "json",
      required: false,
      label: "Forms data",
    },
    // The step a two-step form shows on the canvas (the Steps and Show rows,
    // drawn on this row; bound to the `formStep` variable). A published page
    // always begins on step 1.
    step: {
      type: "number",
      control: "number",
      required: false,
      label: "Steps",
      description: "Shown on the canvas",
    },
    state: {
      type: "string",
      control: "select",
      required: false,
      defaultValue: "initial",
      options: [...joinFormStates],
      description: "Shown on the canvas",
    },
    action: {
      type: "string",
      control: "radio",
      required: false,
      defaultValue: "state",
      options: ["state", "page"],
      label: "After submit",
    },
    actionPage: {
      type: "string",
      control: "url",
      required: false,
      label: "Page",
    },
    // Builder-only: marks a block that uses a site form, with its form's kind
    // (builder forms spec 7.4; docs/ORGANIZEOS-FORK.md section 9, "Site
    // forms"). Only a marked block is staged at publish. Drawn by no row.
    siteForm: {
      type: "string",
      control: "text",
      required: false,
      label: "Site form",
    },
  },
};
