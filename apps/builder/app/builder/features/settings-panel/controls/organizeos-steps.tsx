import { useStore } from "@nanostores/react";
import type { Instance } from "@webstudio-is/sdk";
import {
  Flex,
  Label as BaseLabel,
  ToggleGroup,
  ToggleGroupButton,
  theme,
} from "@webstudio-is/design-system";
import { $organizeosSite } from "~/shared/nano-states";
import { $isContentMode } from "~/shared/nano-states/misc";
import { $dataSourceVariables } from "~/shared/nano-states/variables";
import { $instances, $props } from "~/shared/sync/data-stores";
import {
  rootStepsOf,
  setFormSteps,
} from "~/builder/features/organizeos-panel/form-steps";
import {
  formKindOf,
  isMarkedSiteForm,
} from "~/builder/features/organizeos-panel/site-forms";
import { type ControlProps, VerticalLayout } from "../shared";
import { $selectedInstanceDataProp } from "./organizeos-record";

/**
 * OrganizeOS fork: a site form's Steps and Show rows (two-step forms plan,
 * Fork 1, P5, P14, F6, F11), drawn on the roots' `step` prop row.
 */

/**
 * Whether a root may be offered two steps: the site forms switch on, and a
 * root marked as a site form of the contact-signup or membership kind.
 */
export const stepsOffered = (rootId: Instance["id"]) =>
  $organizeosSite.get()?.siteFormsEnabled === true &&
  isMarkedSiteForm(rootId) &&
  ["contact-signup", "membership"].includes(
    formKindOf(rootId, $selectedInstanceDataProp.get())
  );

/**
 * Which rows the `step` row draws: Steps (both choices, or One alone on a
 * two-step root that may not be two-step), never in content mode; Show while
 * the root is two-step. Undefined when it draws neither.
 */
export const stepRowsOf = (rootId: Instance["id"]) => {
  const { twoStep } = rootStepsOf(rootId, $instances.get(), $props.get());
  const offered = stepsOffered(rootId);
  const steps =
    $isContentMode.get() === false && (offered || twoStep)
      ? offered
        ? (["1", "2"] as const)
        : (["1"] as const)
      : undefined;
  if (steps === undefined && twoStep === false) {
    return;
  }
  return { steps, show: twoStep };
};

const stepChoices = { "1": "One", "2": "Two" } as const;

const textButton = {
  width: "auto",
  paddingInline: theme.spacing[3],
};

/**
 * Steps: One or Two, each one write and one undo (setFormSteps). Show: which
 * step the canvas shows. As the State row, Show sets the `formStep` variable
 * the root's `step` reads on the canvas only, writing nothing to the project
 * and adding nothing to undo; read-only while `step` is not that variable
 * alone.
 */
export const SignupStepsControl = ({
  instanceId,
  computedValue,
}: ControlProps<"text">) => {
  // re-read on every change the rows depend on
  useStore($instances);
  useStore($props);
  useStore($organizeosSite);
  useStore($isContentMode);
  useStore($selectedInstanceDataProp);
  const rows = stepRowsOf(instanceId);
  if (rows === undefined) {
    return null;
  }
  const { twoStep, variableId } = rootStepsOf(
    instanceId,
    $instances.get(),
    $props.get()
  );
  const shown = computedValue === 2 || computedValue === "2" ? "2" : "1";
  return (
    <Flex direction="column" css={{ gap: theme.spacing[3] }}>
      {rows.steps !== undefined && (
        <VerticalLayout label={<BaseLabel>Steps</BaseLabel>}>
          <ToggleGroup
            type="single"
            value={twoStep ? "2" : "1"}
            onValueChange={(value: string) => {
              if (value === "1" || value === "2") {
                void setFormSteps(instanceId, value === "2" ? 2 : 1);
              }
            }}
          >
            {rows.steps.map((value) => (
              <ToggleGroupButton key={value} value={value} css={textButton}>
                {stepChoices[value]}
              </ToggleGroupButton>
            ))}
          </ToggleGroup>
        </VerticalLayout>
      )}
      {rows.show && (
        <VerticalLayout label={<BaseLabel>Show</BaseLabel>}>
          <ToggleGroup
            type="single"
            value={shown}
            disabled={variableId === undefined}
            onValueChange={(value: string) => {
              if (
                variableId !== undefined &&
                (value === "1" || value === "2")
              ) {
                $dataSourceVariables.set(
                  new Map($dataSourceVariables.get()).set(
                    variableId,
                    Number(value)
                  )
                );
              }
            }}
          >
            {(["1", "2"] as const).map((value) => (
              <ToggleGroupButton key={value} value={value} css={textButton}>
                {`Step ${value}`}
              </ToggleGroupButton>
            ))}
          </ToggleGroup>
        </VerticalLayout>
      )}
    </Flex>
  );
};
