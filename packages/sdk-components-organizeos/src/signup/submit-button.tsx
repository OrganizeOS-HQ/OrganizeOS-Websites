import {
  forwardRef,
  useContext,
  type ComponentProps,
  type ElementRef,
} from "react";
import { ReactSdkContext } from "@webstudio-is/react-sdk/runtime";
import { FormRootContext, useRegisterPart } from "../form/context";
import { FormStepContext } from "../form/steps";

/**
 * Submit Button: submits its root. Disabled, with `data-state="submitting"`,
 * while the root submits. On the canvas the submitting state only sets
 * `data-state`, for styling, so the button stays selectable.
 */
export const SubmitButton = forwardRef<
  ElementRef<"button">,
  ComponentProps<"button">
>(({ children, disabled, ...props }, ref) => {
  const { renderer } = useContext(ReactSdkContext);
  const root = useContext(FormRootContext);
  const hiddenStep = useContext(FormStepContext)?.shown === false;
  useRegisterPart({ kind: "submit" });
  // The button of a two-step form's step that is not shown renders nothing
  // off the canvas (it has registered, so the canvas check counts it): the
  // form's default button, the one Enter clicks, is the shown step's.
  if (hiddenStep && renderer !== "canvas") {
    return null;
  }
  const submitting = root?.state === "submitting";
  return (
    <button
      {...props}
      type="submit"
      disabled={(submitting && renderer !== "canvas") || disabled}
      data-state={submitting ? "submitting" : undefined}
      ref={ref}
    >
      {children}
    </button>
  );
});

SubmitButton.displayName = "SubmitButton";
