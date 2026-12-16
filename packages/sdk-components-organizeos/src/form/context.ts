import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { FormStepContext } from "./steps";

/** A form field as the platform describes it (`GET /v1/forms`, `fields[]`). */
export type FormFieldConfig = {
  name: string;
  label: string;
  /** text, email, phone, textarea, select or checkbox; anything else renders as text. */
  type: string;
  required: boolean;
  options: readonly string[] | null;
  /**
   * The most characters the platform takes for the field, when the root knows a
   * limit lower than the usual one (`/v1/forms` configs carry none). A Field
   * Input stops typing there, or at the designer's own shorter `maxLength`.
   */
  maxLength?: number;
  /**
   * The fewest characters the root takes for the field: the Join Form's
   * Password. A Field Input sets it as `minlength`.
   */
  minLength?: number;
  /**
   * The definition's consent marker (`consent`), e.g. "sms" for the SMS
   * opt-in. Read to render the field and never sent: the label of a consent
   * field is the platform's wording, read from the Forms data at render.
   */
  consent?: string;
  /**
   * The definition's consent wording version (`consent_version`). Read and
   * never sent: the platform takes the version from its stored config.
   */
  consentVersion?: string;
  /**
   * The definition's `step`, 2 for a two-step site form's step-2 field and
   * absent otherwise. Read and never sent: a published page lays its steps
   * out from its own tree.
   */
  step?: 2;
};

/**
 * A part announces itself to its root, so the root knows which fields it
 * collects and, on the canvas, which parts it lacks.
 */
export type FormPart = {
  /**
   * field, input and submit are the Signup Form's. The RSVP Form adds the
   * composite parts: guests, shifts, questions and consent, each of which
   * renders its own controls. The Join Form adds terms, its Terms line.
   */
  kind:
    | "field"
    | "input"
    | "submit"
    | "guests"
    | "shifts"
    | "questions"
    | "consent"
    | "terms"
    | "password"
    | "step";
  /** The form field a Field or a Field Input stands for. */
  name?: string;
  /** Reads a Field Input's current value the way the platform expects it. */
  read?: () => string;
  /**
   * Reads a composite part's current value, in the shape its root puts in the
   * body: the rows of Guests, the selection of Shift Options, the answers of
   * Questions, the box of Email Consent. Like `read`, keep it stable between
   * renders (`useCallback`): a new function registers the part again.
   */
  collect?: () => unknown;
  /**
   * Returns the part's rendered element, so its root can tell whether the
   * visitor sees it (the Join Form's Terms line). Like `read`, keep it stable
   * between renders.
   */
  element?: () => Element | null;
  /**
   * The Form Step the part sits in: 2 for a part inside a step-2 Form Step,
   * else 1. A Form Step registers itself with its own number. Undefined
   * outside any Form Step, which counts as step 1.
   */
  step?: 1 | 2;
  /** A Form Step's own mark: it sits inside another Form Step. */
  nested?: boolean;
};

/** What a root shares with its parts. */
export type FormRoot = {
  register: (part: FormPart) => () => void;
  /** The fields of the root's record, undefined while the record is unknown. */
  fields: readonly FormFieldConfig[] | undefined;
  /**
   * The root's form is a site form (builder forms spec 9): a Field carrying
   * its own definition renders from it on the canvas and in the preview.
   */
  site?: boolean;
  /** A generic message per field name, from an `invalid_field` answer. */
  fieldErrors: ReadonlyMap<string, string>;
  /** The root's current state, in the family's own state names. */
  state: string;
  /**
   * The step the root shows, 1 or 2: a Form Step whose number it is not
   * hides itself. Undefined for a root without steps.
   */
  step?: 1 | 2;
};

export const FormRootContext = createContext<FormRoot | undefined>(undefined);

/**
 * The root's side of registration. Parts register in a layout effect, so the
 * root renders again with every part known before the browser paints: the
 * canvas check never flashes a warning for a part that is about to register.
 */
export const usePartRegistry = () => {
  const [registry, setRegistry] = useState<ReadonlyMap<number, FormPart>>(
    () => new Map()
  );
  const lastKey = useRef(0);
  const register = useCallback((part: FormPart) => {
    lastKey.current += 1;
    const key = lastKey.current;
    setRegistry((previous) => new Map(previous).set(key, part));
    return () => {
      setRegistry((previous) => {
        const next = new Map(previous);
        next.delete(key);
        return next;
      });
    };
  }, []);
  const parts = useMemo(() => Array.from(registry.values()), [registry]);
  return { parts, register };
};

/**
 * The part's side: register with the closest root, if there is one. A part
 * inside a Form Step registers with that step's number; a Form Step passes
 * its own.
 */
export const useRegisterPart = (part: FormPart | undefined) => {
  const register = useContext(FormRootContext)?.register;
  const enclosing = useContext(FormStepContext)?.step;
  const kind = part?.kind;
  const name = part?.name;
  const read = part?.read;
  const collect = part?.collect;
  const element = part?.element;
  const step = part?.step ?? enclosing;
  const nested = part?.nested;
  useLayoutEffect(() => {
    if (register === undefined || kind === undefined) {
      return;
    }
    return register({
      kind,
      name,
      read,
      collect,
      element,
      ...(step === undefined ? {} : { step }),
      ...(nested === undefined ? {} : { nested }),
    });
  }, [register, kind, name, read, collect, element, step, nested]);
};
