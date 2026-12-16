import {
  forwardRef,
  useCallback,
  useContext,
  useMemo,
  useRef,
  type ComponentProps,
  type ElementRef,
} from "react";
import { FormRootContext, useRegisterPart } from "./context";
import { useMergedRef } from "./merge-ref";
import { FormStepContext, stepNumber, type FormStepValue } from "./steps";

type FormStepProps = ComponentProps<"div"> & {
  /** The number 2 is step 2; anything else is step 1. */
  step?: unknown;
};

/**
 * Form Step: one step of a two-step site form. Its preset style is
 * `display: contents`, so its Fields and button lay out in the parent as if
 * it were absent. The step its root does not show stays mounted, so its
 * values and parts survive, but is `hidden`, `inert` and `display: none`
 * (the inline style beats the preset `display: contents`): out of the
 * accessibility tree and the tab order. Its controls are disabled, and its
 * Submit Button renders nothing off the canvas.
 */
export const FormStep = forwardRef<ElementRef<"div">, FormStepProps>(
  ({ step, children, style, hidden, ...props }, forwardedRef) => {
    const root = useContext(FormRootContext);
    const parent = useContext(FormStepContext);
    const number = stepNumber(step);
    const elementRef = useRef<HTMLDivElement | null>(null);
    const ref = useMergedRef(forwardedRef, elementRef);
    const element = useCallback(() => elementRef.current, []);
    useRegisterPart({
      kind: "step",
      step: number,
      element,
      nested: parent !== undefined,
    });
    const shown =
      (root?.step === undefined || root.step === number) &&
      parent?.shown !== false;
    const value = useMemo<FormStepValue>(
      () => ({ step: number, shown }),
      [number, shown]
    );
    return (
      <div
        {...props}
        ref={ref}
        hidden={shown ? hidden : true}
        {...(shown ? {} : { inert: "" })}
        style={shown ? style : { ...style, display: "none" }}
      >
        <FormStepContext.Provider value={value}>
          {children}
        </FormStepContext.Provider>
      </div>
    );
  }
);

FormStep.displayName = "FormStep";
