import {
  forwardRef,
  useContext,
  useId,
  useMemo,
  type ComponentProps,
  type ElementRef,
} from "react";
import { FormRootContext, useRegisterPart } from "../form/context";
import { FieldContext, type FieldContextValue } from "../signup/field";
import { passwordFieldConfig } from "./forms-data";

type PasswordFieldProps = ComponentProps<"div">;

/**
 * Password Field: the Join Form's password, a Field fixed to `password`. It
 * provides its own config to its Label, Input and Message, whatever the Forms
 * data says, so its input is a required `type="password"` input with
 * `autocomplete="new-password"` even while the data loads or fails. It takes
 * no form field: nothing can point it at another field. Its value goes in the
 * body's `password`, never in `fields`.
 */
export const PasswordField = forwardRef<ElementRef<"div">, PasswordFieldProps>(
  (
    {
      children,
      // a pasted Field's props never reach the DOM, nor re-point the part
      field: _field,
      fieldType: _fieldType,
      options: _options,
      required: _required,
      ...props
    }: PasswordFieldProps & {
      field?: unknown;
      fieldType?: unknown;
      options?: unknown;
      required?: unknown;
    },
    ref
  ) => {
    const root = useContext(FormRootContext);
    const id = useId();
    const name = passwordFieldConfig.name;
    // its own kind, so a plain Field keyed `password` never stands in for it
    useRegisterPart({ kind: "password", name });
    const error = root?.fieldErrors.get(name);
    const value = useMemo<FieldContextValue>(
      () => ({
        name,
        config: passwordFieldConfig,
        inputId: `${id}input`,
        messageId: `${id}message`,
        error,
      }),
      [name, id, error]
    );
    return (
      <div {...props} ref={ref}>
        <FieldContext.Provider value={value}>{children}</FieldContext.Provider>
      </div>
    );
  }
);

PasswordField.displayName = "PasswordField";
