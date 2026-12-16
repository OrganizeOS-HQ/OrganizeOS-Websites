import {
  Children,
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useId,
  useMemo,
  useRef,
  type ComponentProps,
  type ElementRef,
  type ReactNode,
} from "react";
import { ReactSdkContext } from "@webstudio-is/react-sdk/runtime";
import {
  FormRootContext,
  useRegisterPart,
  type FormFieldConfig,
} from "../form/context";
import { useMergedRef } from "../form/merge-ref";
import { FormStepContext } from "../form/steps";
import { isRequiredField } from "./forms-data";

export type FieldContextValue = {
  name: string;
  /** The form's config for this field, undefined when the form lacks it. */
  config: FormFieldConfig | undefined;
  inputId: string;
  messageId: string;
  error: string | undefined;
};

/**
 * What a Field shares with its Label, Input and Message. Exported for the
 * Join Form's Password Field, which provides its own fixed config.
 */
export const FieldContext = createContext<FieldContextValue | undefined>(
  undefined
);

type FieldProps = ComponentProps<"div"> & {
  /** The form field's name, as the form names it (email, first_name, ...). */
  field?: string;
  /**
   * A site form's Field carries its definition (builder forms spec 9): the
   * type, the options and whether it is required. They win on the canvas and
   * in the preview, so a field added in the builder shows before the publish
   * that adds it to the live definition; a published page and a CRM form
   * read the form's own definition.
   */
  fieldType?: string;
  options?: unknown;
  required?: boolean;
};

/** A Field's own definition, from its props, or undefined without a type. */
const ownConfig = (
  name: string,
  fieldType: unknown,
  options: unknown,
  required: unknown
): FormFieldConfig | undefined => {
  if (typeof fieldType !== "string" || fieldType.trim() === "") {
    return;
  }
  return {
    name,
    label: name,
    type: fieldType,
    required: required === true,
    options: Array.isArray(options)
      ? options.filter((option): option is string => typeof option === "string")
      : null,
  };
};

/**
 * Field: names one form field and wires its Label, Input and Message
 * together (`for`, `id`, `aria-describedby`, `aria-invalid`). Once its root's
 * form is known, a Field naming a field the form lacks renders nothing on a
 * published page or in the preview (it was never sent); the canvas still
 * shows it, and its root's canvas check names it.
 */
export const Field = forwardRef<ElementRef<"div">, FieldProps>(
  ({ field, fieldType, options, required, children, ...props }, ref) => {
    const root = useContext(FormRootContext);
    const { renderer } = useContext(ReactSdkContext);
    const id = useId();
    const name = typeof field === "string" ? field.trim() : "";
    useRegisterPart({ kind: "field", name });
    const definition = root?.fields?.find((item) => item.name === name);
    const own = useMemo(
      () => ownConfig(name, fieldType, options, required),
      [name, fieldType, options, required]
    );
    const ownWins =
      own !== undefined &&
      root?.site === true &&
      (renderer === "canvas" || renderer === "preview");
    const config = ownWins ? own : definition;
    const error = root?.fieldErrors.get(name);
    const value = useMemo(
      () => ({
        name,
        config,
        inputId: `${id}input`,
        messageId: `${id}message`,
        error,
      }),
      [name, config, id, error]
    );
    if (
      ownWins === false &&
      renderer !== "canvas" &&
      root?.fields !== undefined &&
      definition === undefined
    ) {
      return null;
    }
    return (
      <div {...props} ref={ref}>
        <FieldContext.Provider value={value}>{children}</FieldContext.Provider>
      </div>
    );
  }
);

Field.displayName = "Field";

/**
 * Field Label: the field's label; its text is the designer's, except for a
 * consent field, whose label is the form's own wording, read from the Forms
 * data at render so the site never stores it.
 */
export const FieldLabel = forwardRef<
  ElementRef<"label">,
  ComponentProps<"label">
>(({ children, ...props }, ref) => {
  const field = useContext(FieldContext);
  const consentLabel =
    field?.config?.consent === undefined ? undefined : field.config.label;
  return (
    <label {...props} htmlFor={field?.inputId ?? props.htmlFor} ref={ref}>
      {consentLabel ?? children}
    </label>
  );
});

FieldLabel.displayName = "FieldLabel";

const autoCompleteByName: Record<string, string> = {
  email: "email",
  first_name: "given-name",
  last_name: "family-name",
  name: "name",
  password: "new-password",
  phone: "tel",
  postal_code: "postal-code",
  zip: "postal-code",
};

const getAutoComplete = (name: string, type: string) => {
  if (Object.hasOwn(autoCompleteByName, name)) {
    return autoCompleteByName[name];
  }
  if (type === "email") {
    return "email";
  }
  if (type === "phone" || type === "tel") {
    return "tel";
  }
  if (type === "password") {
    return "new-password";
  }
};

type InputElement = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

/**
 * The longest value the platform takes for a field: it refuses a longer one
 * with an invalid_request that names no field, so the visitor would see only
 * the generic error. The browser stops the typing there instead.
 */
const maxValueLength = 2000;

/**
 * The smallest of the platform's limit, the root's own limit for this field
 * (an RSVP's phone takes 40) and the designer's `maxLength`, ignoring a limit
 * that is not a whole number of at least 0.
 */
const getMaxLength = (
  fieldMaxLength: number | undefined,
  designerMaxLength: unknown
) => {
  let result = maxValueLength;
  for (const limit of [fieldMaxLength, designerMaxLength]) {
    const length = Number(limit);
    if (Number.isInteger(length) && length >= 0 && length < result) {
      result = length;
    }
  }
  return result;
};

/** A checkbox sends "true" when checked and "" when not, as Website Lite does. */
const readInputValue = (element: InputElement | null) => {
  if (element === null) {
    return "";
  }
  // only an input's type is "checkbox"; a textarea's is "textarea", a select's "select-one"
  if (element.type === "checkbox") {
    return (element as HTMLInputElement).checked ? "true" : "";
  }
  return element.value;
};

type FieldInputProps = Omit<ComponentProps<"input">, "children"> & {
  children?: ReactNode;
};

/**
 * Field Input: the input its field's type calls for (a text, email or phone
 * input, a textarea, a select with the form's options, or a checkbox), named
 * and required as the form says. The designer's attributes (placeholder,
 * classes) pass through; name, type, id and required are the form's, and a
 * typed value stops at the platform's limit for the field (or the designer's
 * shorter `maxLength`).
 */
export const FieldInput = forwardRef<InputElement, FieldInputProps>(
  (
    // children never reach a void element, the field decides the type, and
    // values stay uncontrolled
    {
      children: _children,
      type: _type,
      value,
      defaultValue,
      checked,
      defaultChecked,
      placeholder,
      ...props
    },
    forwardedRef
  ) => {
    const field = useContext(FieldContext);
    // A two-step form's step that is not shown: its controls are disabled,
    // so a required, empty one never blocks the other step's button.
    const hiddenStep = useContext(FormStepContext)?.shown === false;
    const elementRef = useRef<InputElement | null>(null);
    const ref = useMergedRef(forwardedRef, elementRef);
    const read = useCallback(() => readInputValue(elementRef.current), []);
    useRegisterPart(
      field === undefined
        ? undefined
        : { kind: "input", name: field.name, read }
    );
    const type = field?.config?.type ?? "text";
    const invalid = field?.error !== undefined;
    const common = {
      ...props,
      id: field?.inputId ?? props.id,
      name: field?.name ?? props.name,
      required: field?.config !== undefined && isRequiredField(field.config),
      "aria-describedby": field?.messageId ?? props["aria-describedby"],
      "aria-invalid": invalid ? true : undefined,
      "data-invalid": invalid ? "" : undefined,
      ...(hiddenStep ? { disabled: true } : {}),
    };
    if (type === "textarea") {
      return (
        <textarea
          {...(common as ComponentProps<"textarea">)}
          maxLength={getMaxLength(field?.config?.maxLength, props.maxLength)}
          placeholder={placeholder}
          defaultValue={value ?? defaultValue}
          ref={ref}
        />
      );
    }
    if (type === "select") {
      return (
        <select
          {...(common as ComponentProps<"select">)}
          defaultValue={value ?? defaultValue ?? ""}
          ref={ref}
        >
          <option value="">{placeholder ?? "Select..."}</option>
          {(field?.config?.options ?? []).map((option, index) => (
            <option key={index} value={option}>
              {option}
            </option>
          ))}
        </select>
      );
    }
    if (type === "checkbox") {
      return (
        <input
          {...common}
          type="checkbox"
          value="true"
          defaultChecked={checked ?? defaultChecked}
          ref={ref}
        />
      );
    }
    if (type === "password") {
      // A password is never a designer's value: no value or defaultValue
      // reaches the build or the server-rendered page.
      return (
        <input
          {...common}
          type="password"
          minLength={field?.config?.minLength}
          maxLength={getMaxLength(field?.config?.maxLength, props.maxLength)}
          autoComplete="new-password"
          placeholder={placeholder}
          ref={ref}
        />
      );
    }
    const inputType =
      type === "email" || type === "number" || type === "date" || type === "url"
        ? type
        : type === "phone" || type === "tel"
          ? "tel"
          : "text";
    return (
      <input
        {...common}
        type={inputType}
        maxLength={getMaxLength(field?.config?.maxLength, props.maxLength)}
        autoComplete={
          getAutoComplete(field?.name ?? "", type) ?? props.autoComplete
        }
        placeholder={placeholder}
        defaultValue={value ?? defaultValue}
        ref={ref}
      />
    );
  }
);

FieldInput.displayName = "FieldInput";

/**
 * Field Message: the field's error text after the platform refuses it; its
 * own children (a hint) otherwise, and hidden while it has neither. The input
 * points at it with `aria-describedby`.
 */
export const FieldMessage = forwardRef<
  ElementRef<"div">,
  ComponentProps<"div">
>(({ children, ...props }, ref) => {
  const field = useContext(FieldContext);
  const error = field?.error;
  // nothing to say: out of the layout, so it adds no gap under the input and
  // the canvas draws no empty box for it
  const isEmpty =
    error === undefined &&
    Children.toArray(children).every((child) => child === "");
  return (
    <div
      {...props}
      id={field?.messageId ?? props.id}
      data-invalid={error === undefined ? undefined : ""}
      hidden={isEmpty ? true : props.hidden}
      ref={ref}
    >
      {error ?? children}
    </div>
  );
});

FieldMessage.displayName = "FieldMessage";
