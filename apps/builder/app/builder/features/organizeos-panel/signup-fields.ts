import { nanoid } from "nanoid";
import {
  type DataSources,
  type Instance,
  type Instances,
  type Prop,
  type Props,
  decodeDataVariableId,
  encodeDataSourceVariable,
} from "@webstudio-is/sdk";
import { getExpressionIdentifiers } from "@webstudio-is/expression";
import { renderTemplate } from "@webstudio-is/template";
import {
  type InstanceSelector,
  BuilderRuntimeError,
} from "@webstudio-is/project-build/runtime";
// the narrow exports, as the block insert imports localStylesFirst: neither
// brings the template catalog into the canvas
import { STEP_NOTE_LABEL } from "@organizeos/site-components/form-step-template";
import { localStylesFirst } from "@organizeos/site-components/style-order";
import {
  type FieldTemplateField,
  consentLabelExpression,
  fieldTemplate,
  getFieldNavigatorLabel,
} from "@organizeos/site-components/field-template";
import {
  passwordFieldTemplate,
  termsLineTemplate,
} from "@organizeos/site-components/join-parts-template";
import {
  type SignupFormResolution,
  isRequiredField,
  resolveSignupForm,
} from "@organizeos/site-components/forms-data";
import {
  reservedFieldNames,
  resolveJoinForm,
} from "@organizeos/site-components/join-forms-data";
import { formRootComponents } from "~/shared/organizeos-site-forms";
import { builderApi } from "~/shared/builder-api";
import { platformName } from "~/shared/branding";
import {
  type RuntimeMutationAccumulator,
  executeStagedRuntimeMutation,
} from "~/shared/instance-utils/data";
import { $instances, $project, $resources } from "~/shared/sync/data-stores";
import {
  type OrganizeosPresetIds,
  completeOrganizeosFragment,
  completeOrganizeosInsertMutable,
  getOrganizeosPresetIds,
  isOrganizeosBlocksEnabled,
  organizeosNamespace,
} from "./insert-organizeos-block";
import { updateWebstudioDataStaged } from "./staged-data";

/**
 * The Signup Form's Fields list (fork doc section 9, "In the builder"): which
 * of its form's fields the root has a Field for, where a new Field goes, the
 * one warning line, and the writes the list, the Form change and the Field's
 * form field select make.
 *
 * Everything is read from the build (`$instances` and `$props`), never from
 * the canvas's part registry: the template unmounts Form Content in the
 * states that replace it, and a list read from the canvas would uncheck
 * itself there.
 */

/** A form field as the blocks read the Forms data (`FormFieldConfig`). */
export type FormField = NonNullable<SignupFormResolution["fields"]>[number];

export const signupFormComponent = `${organizeosNamespace}:SignupForm`;
export const joinFormComponent = `${organizeosNamespace}:JoinForm`;
export const fieldComponent = `${organizeosNamespace}:Field`;
export const submitButtonComponent = `${organizeosNamespace}:SubmitButton`;
/** A two-step site form's step (two-step forms plan, Fork 1). */
export const formStepComponent = `${organizeosNamespace}:FormStep`;
export const passwordFieldComponent = `${organizeosNamespace}:PasswordField`;
export const termsLineComponent = `${organizeosNamespace}:TermsLine`;

/**
 * The root components the Fields logic serves, the publish step's form roots
 * (shared/organizeos-site-forms.ts); the Join Form adds its root there.
 */
export { formRootComponents };

/**
 * A form root's form as the Fields logic reads it (fork PR 3, P7): a Signup
 * Form's through resolveSignupForm, a Join Form's through resolveJoinForm.
 * A Join Form's `fields` are Email and its form's own fields: never the
 * password, never a reserved name (P8), so no path makes a Field of one.
 * `unavailable: "none"` is a Join Form with no form, which has no org
 * defaults.
 */
export type FormRootResolution = {
  formId: string | undefined;
  fields: readonly FormField[] | undefined;
  unavailable: undefined | "none" | "data" | "record" | "kind";
  site: boolean;
  /** Whether the root is a Join Form. */
  join: boolean;
};

export const resolveFormRoot = (
  component: undefined | string,
  record: unknown,
  data: unknown
): FormRootResolution => {
  if (component !== joinFormComponent) {
    return { ...resolveSignupForm(record, data), join: false };
  }
  const resolution = resolveJoinForm(record, data);
  const email = resolution.fields?.find((field) => field.name === "email");
  return {
    formId: resolution.formId,
    fields:
      resolution.formFields === undefined
        ? undefined
        : [...(email === undefined ? [] : [email]), ...resolution.formFields],
    unavailable: resolution.unavailable,
    site: resolution.site,
    join: true,
  };
};

/**
 * The keys a Join Form's writes never make a Field of: the password and the
 * honeypot, and, where the write is not the Fields list's own, Email.
 */
export const isJoinReservedKey = (key: string) =>
  key !== "email" && reservedFieldNames.has(key);

// Every root that gives its Fields a form: a Field belongs to the closest one,
// so the walk below a root stops at another.
const formContextComponents = () =>
  new Set([...formRootComponents, `${organizeosNamespace}:RsvpForm`]);

/**
 * The closest form root of a selection, the selection itself included, as a
 * selector; undefined when the closest root that gives Fields a form is not
 * one the Fields logic serves (an RSVP Form), or there is none.
 */
export const findSignupFormRoot = (
  selector: InstanceSelector,
  instances: Instances
): undefined | InstanceSelector => {
  const contexts = formContextComponents();
  for (let index = 0; index < selector.length; index += 1) {
    const component = instances.get(selector[index])?.component;
    if (component !== undefined && contexts.has(component)) {
      return formRootComponents.has(component)
        ? selector.slice(index)
        : undefined;
    }
  }
};

/**
 * Whether a root sits inside another form: an ancestor whose tag is `form`,
 * the root's own tag excluded (a Signup Form renders a form itself).
 */
export const isNestedInForm = (
  rootSelector: InstanceSelector,
  instanceTags: ReadonlyMap<Instance["id"], string>
) => rootSelector.slice(1).some((id) => instanceTags.get(id) === "form");

export type Placed = {
  id: Instance["id"];
  parentId: Instance["id"];
  index: number;
};

/**
 * The descendants of a root in document order, each with its parent and its
 * place there, not below another form root.
 */
export const walkRoot = (rootId: Instance["id"], instances: Instances) => {
  const contexts = formContextComponents();
  const placed: Placed[] = [];
  const visit = (parentId: Instance["id"]) => {
    instances.get(parentId)?.children.forEach((child, index) => {
      if (child.type !== "id") {
        return;
      }
      const instance = instances.get(child.value);
      if (instance === undefined) {
        return;
      }
      placed.push({ id: instance.id, parentId, index });
      if (contexts.has(instance.component) === false) {
        visit(instance.id);
      }
    });
  };
  visit(rootId);
  return placed;
};

/** A Form Step's number: its `step` prop the number 2 is step 2, else 1. */
export const formStepNumber = (stepId: Instance["id"], props: Props): 1 | 2 => {
  for (const prop of props.values()) {
    if (prop.instanceId === stepId && prop.name === "step") {
      return prop.type === "number" && prop.value === 2 ? 2 : 1;
    }
  }
  return 1;
};

/**
 * A root's Form Steps (two-step forms, Fork 1): each descendant's nearest
 * Form Step (undefined outside any), and each Form Step's number, in tree
 * order. The publish step reads steps the same way.
 */
export const stepTreeOf = (
  rootId: Instance["id"],
  instances: Instances,
  props: Props
) => {
  const placed = walkRoot(rootId, instances);
  const nearest = new Map<Instance["id"], Instance["id"] | undefined>();
  const formSteps: Array<{
    id: Instance["id"];
    step: 1 | 2;
    /** It sits inside another Form Step. */
    nested: boolean;
  }> = [];
  for (const { id, parentId } of placed) {
    const above = parentId === rootId ? undefined : nearest.get(parentId);
    if (instances.get(id)?.component === formStepComponent) {
      formSteps.push({
        id,
        step: formStepNumber(id, props),
        nested: above !== undefined,
      });
      nearest.set(id, id);
    } else {
      nearest.set(id, above);
    }
  }
  const numberOf = new Map(formSteps.map(({ id, step }) => [id, step]));
  /** The step an instance is on: its nearest Form Step's, undefined outside. */
  const stepOf = (id: Instance["id"]) => {
    const stepId = nearest.get(id);
    return stepId === undefined ? undefined : numberOf.get(stepId);
  };
  return {
    placed,
    formSteps,
    /** The nearest Form Step of an instance, its own id for a Form Step. */
    nearestStepOf: (id: Instance["id"]) => nearest.get(id),
    stepOf,
    twoStep: formSteps.some(({ step }) => step === 2),
  };
};

/**
 * Every descendant Field of the root, by its trimmed `field` prop, in
 * document order. The step facts are always given; they are optional in the
 * type, where a list without them is one step. A bound `field` counts by its computed value when
 * `computedName` gives one, and is listed in `bound` otherwise, so it is never
 * reported "Not in form".
 */
export const listRootFields = (
  rootId: Instance["id"],
  instances: Instances,
  props: Props,
  computedName?: ComputedFieldName
): {
  byName: Map<string, Instance["id"][]>;
  order: string[];
  bound: Instance["id"][];
  hasSubmit: boolean;
  /** A Join Form's Password Field is under the root (fork PR 3, P6). */
  hasPassword: boolean;
  /** A Join Form's Terms line is under the root. */
  hasTerms: boolean;
  /** The root holds a step-2 Form Step: it is two-step. */
  twoStep?: boolean;
  /** The root's Form Steps, in tree order. */
  formSteps?: ReturnType<typeof stepTreeOf>["formSteps"];
  /**
   * Each key's step: 1 when any of its Fields is on step 1 or outside the
   * steps, else 2 (the publish step's rule).
   */
  keySteps?: Map<string, 1 | 2>;
  /** The steps that hold a Submit Button. */
  buttonSteps?: Set<1 | 2>;
  /** The steps the Terms lines are on, undefined outside the steps. */
  termsSteps?: Array<1 | 2 | undefined>;
  /** The steps the Password Fields are on, undefined outside the steps. */
  passwordSteps?: Array<1 | 2 | undefined>;
  /** Some keyed Field sits outside every Form Step. */
  fieldOutsideSteps?: boolean;
} => {
  const fieldProps = new Map<Instance["id"], Prop>();
  for (const prop of props.values()) {
    if (prop.name === "field") {
      fieldProps.set(prop.instanceId, prop);
    }
  }
  const byName = new Map<string, Instance["id"][]>();
  const order: string[] = [];
  const bound: Instance["id"][] = [];
  let hasSubmit = false;
  let hasPassword = false;
  let hasTerms = false;
  const tree = stepTreeOf(rootId, instances, props);
  const keySteps = new Map<string, 1 | 2>();
  const buttonSteps = new Set<1 | 2>();
  const termsSteps: Array<1 | 2 | undefined> = [];
  const passwordSteps: Array<1 | 2 | undefined> = [];
  let fieldOutsideSteps = false;
  for (const { id } of tree.placed) {
    const component = instances.get(id)?.component;
    const step = tree.stepOf(id);
    if (component === submitButtonComponent) {
      hasSubmit = true;
      if (step !== undefined) {
        buttonSteps.add(step);
      }
    }
    if (component === passwordFieldComponent) {
      hasPassword = true;
      passwordSteps.push(step);
    }
    if (component === termsLineComponent) {
      hasTerms = true;
      termsSteps.push(step);
    }
    if (component !== fieldComponent) {
      continue;
    }
    const prop = fieldProps.get(id);
    let name: undefined | string;
    if (prop === undefined) {
      name = "";
    } else if (prop.type === "string") {
      name = prop.value.trim();
    } else {
      const computed = computedName?.(id);
      name = typeof computed === "string" ? computed.trim() : undefined;
    }
    if (name === undefined) {
      bound.push(id);
      continue;
    }
    const ids = byName.get(name);
    if (ids === undefined) {
      byName.set(name, [id]);
      order.push(name);
    } else {
      ids.push(id);
    }
    if (name !== "") {
      if (step === undefined) {
        fieldOutsideSteps = true;
      }
      keySteps.set(name, keySteps.get(name) === 1 || step !== 2 ? 1 : 2);
    }
  }
  return {
    byName,
    order,
    bound,
    hasSubmit,
    hasPassword,
    hasTerms,
    twoStep: tree.twoStep,
    formSteps: tree.formSteps,
    keySteps,
    buttonSteps,
    termsSteps,
    passwordSteps,
    fieldOutsideSteps,
  };
};

export type FieldRow = {
  name: string;
  label: string;
  checked: boolean;
  locked: boolean;
  consent: boolean;
};

/**
 * One row per field of the resolved form, in the form's order. A row is
 * checked while the root has a Field of its name. A locked field (by default:
 * required, by the blocks' isRequiredField, so never a consent field) is
 * locked only while its Field exists, so a
 * deleted one can be put back from the list. A consent field is listed only
 * while the definition has it, which is what `fields` holds.
 */
export const getFieldRows = (
  fields: readonly FormField[],
  present: ReadonlyMap<string, unknown>,
  isLocked: (field: FormField) => boolean = isRequiredField
): FieldRow[] =>
  fields.map((field) => {
    const checked = present.has(field.name);
    return {
      name: field.name,
      // a consent row by its kind, as the navigator names its Field
      label:
        field.consent === undefined
          ? field.label
          : getFieldNavigatorLabel(field),
      checked,
      locked: checked && isLocked(field),
      consent: field.consent !== undefined,
    };
  });

/**
 * Where a new Field goes in a two-step root's step: after the step's last
 * Field; with none, before its Submit Button; with neither, last in the Form
 * Step. Undefined when the root has no Form Step of that number.
 */
export const findStepInsertTarget = (
  rootId: Instance["id"],
  instances: Instances,
  props: Props,
  step: 1 | 2,
  { exclude }: { exclude?: Instance["id"] } = {}
): undefined | { parentInstanceId: Instance["id"]; insertIndex: number } => {
  const tree = stepTreeOf(rootId, instances, props);
  const stepId = tree.formSteps.find((item) => item.step === step)?.id;
  if (stepId === undefined) {
    return;
  }
  const inStep = tree.placed.filter(
    ({ id }) =>
      id !== stepId && id !== exclude && tree.nearestStepOf(id) === stepId
  );
  const lastField = inStep.findLast(
    ({ id }) => instances.get(id)?.component === fieldComponent
  );
  if (lastField !== undefined) {
    return {
      parentInstanceId: lastField.parentId,
      insertIndex: lastField.index + 1,
    };
  }
  const submit = inStep.find(
    ({ id }) => instances.get(id)?.component === submitButtonComponent
  );
  if (submit !== undefined) {
    return { parentInstanceId: submit.parentId, insertIndex: submit.index };
  }
  return {
    parentInstanceId: stepId,
    insertIndex: instances.get(stepId)?.children.length ?? 0,
  };
};

/**
 * Where a new Field goes: after the last Field; with none, before the first
 * Submit Button; with neither, last in the root's child labelled "Form
 * Content", else in the root's first child instance; never the root itself.
 * With `step`, on a two-step root, in that step (findStepInsertTarget).
 */
export const findFieldInsertTarget = (
  rootId: Instance["id"],
  instances: Instances,
  props?: Props,
  step?: 1 | 2
): undefined | { parentInstanceId: Instance["id"]; insertIndex: number } => {
  if (step !== undefined && props !== undefined) {
    const inStep = findStepInsertTarget(rootId, instances, props, step);
    if (inStep !== undefined) {
      return inStep;
    }
  }
  const placed = walkRoot(rootId, instances);
  const lastField = placed.findLast(
    ({ id }) => instances.get(id)?.component === fieldComponent
  );
  if (lastField !== undefined) {
    return {
      parentInstanceId: lastField.parentId,
      insertIndex: lastField.index + 1,
    };
  }
  const submit = placed.find(
    ({ id }) => instances.get(id)?.component === submitButtonComponent
  );
  if (submit !== undefined) {
    return { parentInstanceId: submit.parentId, insertIndex: submit.index };
  }
  const children = placed
    .filter(({ parentId }) => parentId === rootId)
    .map(({ id }) => instances.get(id) as Instance);
  const container =
    children.find((child) => child.label === "Form Content") ?? children[0];
  if (container === undefined) {
    return;
  }
  return {
    parentInstanceId: container.id,
    insertIndex: container.children.length,
  };
};

/**
 * Whether a root's `data` is bound: an expression that reads at least one
 * variable the project has. Missing, a literal (what an unbind leaves), or an
 * expression whose variables are all gone is not bound, and no load will ever
 * fill it, so it is never taken for loading.
 */
export const isSignupDataBound = (
  rootId: Instance["id"],
  props: Props,
  dataSources: DataSources
) => {
  for (const prop of props.values()) {
    if (
      prop.instanceId === rootId &&
      prop.name === "data" &&
      prop.type === "expression"
    ) {
      return Array.from(getExpressionIdentifiers(prop.value)).some(
        (identifier) => {
          const id = decodeDataVariableId(identifier);
          return id !== undefined && dataSources.has(id);
        }
      );
    }
  }
  return false;
};

type WarningRootFields = ReturnType<typeof listRootFields>;

/**
 * The one warning line, in the order the spec gives (fork PR 3, P8), or
 * undefined. While bound `data` loads, nothing. With `data` unbound, its own
 * line says so (the Fields row's "No forms data"), and this runs the checks
 * that need no data: with no form picked the org defaults' fields, else the
 * Submit Button. A Join Form with no form says "No form", since its picker
 * has no org defaults.
 */
export const getSignupWarning = ({
  nested,
  dataBound,
  data,
  resolution,
  rootFields,
  failedLoads,
  siteForm = false,
  lockedFields = [],
  notSaved = false,
  differsElsewhere = false,
  stepsAllowed = false,
}: {
  nested: boolean;
  /** Whether the root's `data` is bound (isSignupDataBound). */
  dataBound: boolean;
  /** The root's computed `data`. */
  data: unknown;
  resolution: SignupFormResolution | FormRootResolution;
  rootFields: WarningRootFields;
  /** A load the root's `data` reads failed: the record picker says so. */
  failedLoads: boolean;
  /**
   * The root is marked as a site form (fork doc section 9, "Site forms"): its
   * live definition follows the publish, so a field it lacks or requires is
   * not named, Email and the kind's locked keys (`lockedFields`) excepted.
   */
  siteForm?: boolean;
  /**
   * A marked root's kind's locked keys besides Email, with their labels
   * (Full name on Member signup, Message on Contact us): the platform adds
   * and requires each, so a root without it is refused on every submit.
   * Passed in, since F1 may not have loaded.
   */
  lockedFields?: ReadonlyArray<{ name: string; label: string }>;
  /** The form's last Lists, Confirm by email or Notify write failed. */
  notSaved?: boolean;
  /** Another site-form root on the same form sends another list. */
  differsElsewhere?: boolean;
  /**
   * Whether the root may be two-step: a marked site form of the
   * contact-signup or membership kind with a form (two-step forms, Fork 1).
   */
  stepsAllowed?: boolean;
}): undefined | string => {
  // nothing while the forms load
  if (dataBound && data === undefined) {
    return;
  }
  if (nested) {
    return "Nested in a form";
  }
  const { byName, order, hasSubmit } = rootFields;
  const { fields } = resolution;
  const join = "join" in resolution && resolution.join;
  if (resolution.unavailable === "none") {
    return "No form";
  }
  if (resolution.unavailable !== undefined || fields === undefined) {
    if (dataBound === false) {
      return hasSubmit ? undefined : "No Submit Button";
    }
    return failedLoads ? undefined : "Form not found";
  }
  if (notSaved) {
    return "Not saved";
  }
  const email = fields.find((field) => field.name === "email");
  if (
    email !== undefined &&
    isRequiredField(email) &&
    byName.has("email") === false
  ) {
    return `Missing: ${email.label}`;
  }
  const missing = siteForm
    ? lockedFields.find(
        (field) => field.name !== "email" && byName.has(field.name) === false
      )
    : fields.find(
        (field) => isRequiredField(field) && byName.has(field.name) === false
      );
  if (missing !== undefined) {
    return `Missing: ${missing.label}`;
  }
  if (join && rootFields.hasPassword === false) {
    return "Missing: Password";
  }
  if (join && rootFields.hasTerms === false) {
    return "Missing: Terms";
  }
  const hasSmsConsent = fields.some(
    (field) => field.consent === "sms" && byName.has(field.name)
  );
  if (hasSmsConsent && byName.has("phone") === false) {
    return "SMS needs Phone";
  }
  if (hasSubmit === false) {
    return "No Submit Button";
  }
  const stepWarning = getStepWarning({
    rootFields,
    fields,
    join,
    stepsAllowed,
  });
  if (stepWarning !== undefined) {
    return stepWarning;
  }
  const known = new Set(fields.map((field) => field.name));
  const unknown = order.find((name) =>
    siteForm
      ? name === "" || (join && isJoinReservedKey(name))
      : known.has(name) === false
  );
  if (unknown !== undefined) {
    return `Not in form: ${unknown === "" ? "(blank)" : unknown}`;
  }
  if (differsElsewhere) {
    return "Fields differ on another page";
  }
};

/**
 * A two-step root's warning line, first applicable (two-step forms plan P18,
 * F6): steps on a form that cannot take them, then where Email, Terms and
 * Password sit, a step without a button, the SMS opt-in before Phone, and an
 * empty step 2.
 */
const getStepWarning = ({
  rootFields,
  fields,
  join,
  stepsAllowed,
}: {
  rootFields: WarningRootFields;
  fields: readonly FormField[];
  join: boolean;
  stepsAllowed: boolean;
}): undefined | string => {
  const {
    twoStep,
    formSteps = [],
    keySteps = new Map(),
    buttonSteps = new Set(),
    termsSteps = [],
    passwordSteps = [],
  } = rootFields;
  if (twoStep !== true) {
    return;
  }
  if (stepsAllowed === false) {
    return "Steps need a site form";
  }
  if (keySteps.get("email") === 2) {
    return "Email on step 2";
  }
  if (join && termsSteps.includes(2)) {
    return "Terms on step 2";
  }
  if (join && passwordSteps.some((step) => step !== 2)) {
    return "Password on step 1";
  }
  if (formSteps.some(({ step }) => buttonSteps.has(step) === false)) {
    return "Step without a button";
  }
  const smsBeforePhone = fields.some(
    (field) =>
      field.consent === "sms" &&
      keySteps.get(field.name) === 1 &&
      keySteps.get("phone") === 2
  );
  if (smsBeforePhone) {
    return "SMS opt-in before Phone";
  }
  const stepTwoHolds =
    [...keySteps.values()].includes(2) || (join && passwordSteps.includes(2));
  if (stepTwoHolds === false) {
    return "Step 2 is empty";
  }
};

const toTemplateField = (field: FormField): FieldTemplateField => ({
  name: field.name,
  label: field.label,
  type: field.type,
  ...(field.consent === undefined ? {} : { consent: field.consent }),
});

/** A bound `field`'s computed value, as listRootFields takes it. */
export type ComputedFieldName = (fieldId: Instance["id"]) => string | undefined;

// exported for the site forms' writes (site-forms.ts)
export const getState = (
  accumulator: RuntimeMutationAccumulator
): { instances: Instances; props: Props } => ({
  instances: accumulator.state.instances ?? new Map(),
  props: accumulator.state.props ?? new Map(),
});

/**
 * Inserts a Field for each field the root has none of, in the given order,
 * each where findFieldInsertTarget puts it, all on the accumulator's state: a
 * name already present (a second click before the first settled) is skipped,
 * a Field whose bound `field` computes to it (`computedName`) included.
 * A Field brings no block data: no Resource, DataSource or binding.
 */
export const insertFieldsMutable = (
  accumulator: RuntimeMutationAccumulator,
  rootId: Instance["id"],
  fields: readonly FormField[],
  computedName?: ComputedFieldName
) => {
  for (const field of fields) {
    const { instances, props } = getState(accumulator);
    if (
      listRootFields(rootId, instances, props, computedName).byName.has(
        field.name
      )
    ) {
      continue;
    }
    if (isOrganizeosBlocksEnabled() === false) {
      throw Error(
        `Cannot add ${field.label}: ${platformName} blocks are not available for this site yet.`
      );
    }
    // a two-step root: Email on step 1, every other field at the end of
    // step 2
    const twoStep = stepTreeOf(rootId, instances, props).twoStep;
    const target = findFieldInsertTarget(
      rootId,
      instances,
      props,
      twoStep ? (field.name === "email" ? 1 : 2) : undefined
    );
    if (target === undefined) {
      throw Error(`Cannot add ${field.label}.`);
    }
    const fragment = localStylesFirst(
      renderTemplate(fieldTemplate(toTemplateField(field)), nanoid)
    );
    accumulator.execute({
      id: "instances.insertFragment",
      input: {
        parentInstanceId: target.parentInstanceId,
        fragment,
        // reuses the project's "OS Field", "OS Input" and "OS Message" as
        // they stand, as the block insert does
        conflictResolution: "ours",
        insertIndex: target.insertIndex,
      },
      // the runtime's registry has no OrganizeOS metas (ruling data OQ1)
      context: { allowLegacyContentModelWarnings: true },
    });
  }
};

const fieldLabelComponent = `${organizeosNamespace}:FieldLabel`;

/** A Field's own Field Labels, not those of a Field inside it. */
const findFieldLabels = (fieldId: Instance["id"], instances: Instances) => {
  const labels: Instance["id"][] = [];
  const visit = (parentId: Instance["id"]) => {
    for (const child of instances.get(parentId)?.children ?? []) {
      const instance =
        child.type === "id" ? instances.get(child.value) : undefined;
      if (instance === undefined || instance.component === fieldComponent) {
        continue;
      }
      if (instance.component === fieldLabelComponent) {
        labels.push(instance.id);
      } else {
        visit(instance.id);
      }
    }
  };
  visit(fieldId);
  return labels;
};

/** Whether a Field Label holds a consent label: the expression alone. */
const isConsentLabel = (children: Instance["children"]) =>
  children.length === 1 &&
  children[0].type === "expression" &&
  children[0].value === consentLabelExpression;

/**
 * Binds a root's `data` to the org's Forms catalog again, as the insert binds
 * it: through the insert's own completion (completeOrganizeosFragment, then
 * completeOrganizeosInsertMutable), reusing the root's own binding of the
 * Forms Resource when it is still there, in one transaction and one undo
 * step. The catalog is kept: the Forms Resource is added only when missing,
 * in provisioning's shape, and nothing else of it is written. Refused, with a
 * toast and nothing written, where the insert would be.
 */
export const restoreSignupFormData = async (
  rootId: Instance["id"]
): Promise<boolean> => {
  const project = $project.get();
  const root = $instances.get().get(rootId);
  if (project === undefined || root === undefined) {
    return false;
  }
  const label = "the forms data";
  if (isOrganizeosBlocksEnabled() === false) {
    builderApi.toast.error(
      `Cannot restore ${label}: ${platformName} blocks are not available for this site yet.`
    );
    return false;
  }
  let presetIds: OrganizeosPresetIds;
  try {
    presetIds = await getOrganizeosPresetIds(project.id);
  } catch (error) {
    console.error(error);
    builderApi.toast.error(`Cannot restore ${label}.`);
    return false;
  }
  const completion = completeOrganizeosFragment({
    component: root.component,
    fragment: {
      children: [{ type: "id", value: rootId }],
      instances: [root],
      assets: [],
      dataSources: [],
      resources: [],
      props: [],
      breakpoints: [],
      styleSourceSelections: [],
      styleSources: [],
      styles: [],
    },
    presetIds,
    resources: $resources.get(),
  });
  if (completion.status === "refused" || completion.binding === undefined) {
    builderApi.toast.error(
      `Cannot restore ${label}: this site's link to your organization's data was removed or changed. Contact ${platformName} support to restore it.`
    );
    return false;
  }
  const { binding } = completion;
  try {
    return await updateWebstudioDataStaged((data) => {
      const own = Array.from(data.dataSources.values()).find(
        (dataSource) =>
          dataSource.type === "resource" &&
          dataSource.scopeInstanceId === rootId &&
          dataSource.resourceId === binding.resourceId
      );
      if (own === undefined) {
        completeOrganizeosInsertMutable(
          data,
          completion,
          new Map([[rootId, rootId]])
        );
        return true;
      }
      const variable = encodeDataSourceVariable(own.id);
      for (const bind of binding.binds) {
        for (const prop of data.props.values()) {
          if (prop.instanceId === bind.instanceId && prop.name === bind.prop) {
            data.props.delete(prop.id);
          }
        }
        const id = nanoid();
        data.props.set(id, {
          id,
          instanceId: bind.instanceId,
          name: bind.prop,
          type: "expression",
          value: bind.value(variable),
        });
      }
      return true;
    });
  } catch (error) {
    console.error(error);
    builderApi.toast.error(
      error instanceof Error ? error.message : `Cannot restore ${label}.`
    );
    return false;
  }
};

/**
 * One staged write: one commit, one undo step, no selection change. Resolves
 * false, after a toast, when refused; the runtime's own refusal of the commit
 * is toasted by the commit itself and not again.
 */
export const runStaged = async (
  fallback: string,
  stage: (accumulator: RuntimeMutationAccumulator) => void
): Promise<boolean> => {
  let staged = false;
  try {
    await executeStagedRuntimeMutation((accumulator) => {
      stage(accumulator);
      staged = true;
    });
    return true;
  } catch (error) {
    if (staged && error instanceof BuilderRuntimeError) {
      return false;
    }
    console.error(error);
    builderApi.toast.error(error instanceof Error ? error.message : fallback);
    return false;
  }
};

/** Checking a row: one Field for the field, in one transaction. */
export const addSignupField = (
  rootId: Instance["id"],
  field: FormField,
  computedName?: ComputedFieldName
) =>
  runStaged(`Cannot add ${field.label}.`, (accumulator) =>
    insertFieldsMutable(accumulator, rootId, [field], computedName)
  );

/** Unchecking a row: every Field of the name under the root, in one transaction. */
export const removeSignupField = (rootId: Instance["id"], name: string) =>
  runStaged(`Cannot remove ${name}.`, (accumulator) => {
    const { instances, props } = getState(accumulator);
    const instanceIds = listRootFields(rootId, instances, props).byName.get(
      name
    );
    if (instanceIds === undefined || instanceIds.length === 0) {
      return;
    }
    accumulator.execute({ id: "instances.delete", input: { instanceIds } });
  });

/**
 * The Form change: `record`, and a Field for each required field of the new
 * form the root has none of, in form order, in one transaction. Fields the new
 * form lacks are left; the warning line names them.
 */
export const changeSignupForm = (
  rootId: Instance["id"],
  record: string,
  newFields: readonly FormField[] | undefined,
  computedName?: ComputedFieldName
) =>
  runStaged("Cannot change the form.", (accumulator) => {
    accumulator.execute({
      id: "instances.updateProps",
      input: {
        updates: [
          { instanceId: rootId, name: "record", type: "string", value: record },
        ],
      },
    });
    // A form chosen here is not a site form (those are chosen through
    // matchFieldsToSiteForm): the root loses its site form mark.
    const marked = [...getState(accumulator).props.values()].some(
      (prop) => prop.instanceId === rootId && prop.name === "siteForm"
    );
    if (marked) {
      accumulator.execute({
        id: "instances.deleteProps",
        input: { deletions: [{ instanceId: rootId, name: "siteForm" }] },
      });
    }
    // a CRM form or the org defaults take one step: a two-step root is
    // unwrapped in the same write (two-step forms plan P17)
    unwrapFormStepsMutable(accumulator, rootId);
    // a Join Form's Email, Password and Terms are never added or removed
    // here (11-06 T8), nor a Field keyed with a reserved name (P8)
    const join =
      getState(accumulator).instances.get(rootId)?.component ===
      joinFormComponent;
    insertFieldsMutable(
      accumulator,
      rootId,
      (newFields ?? []).filter(
        (field) =>
          isRequiredField(field) &&
          (join === false || reservedFieldNames.has(field.name) === false)
      ),
      computedName
    );
  });

/**
 * The Field select's write: `field`, the navigator label when it still names
 * the old field (none, the old field's label, or "Field: {label}"), and the
 * Field Label's text where the switch calls for it, in one transaction. A
 * Field that becomes a consent field gets `consentLabelExpression` in its
 * labels, so no text of the old field stays; one that stops being one, or
 * whose labels have no text, gets the new field's label as text. Otherwise a
 * label's text is the designer's and is never touched.
 */
export const changeSignupFieldName = (
  fieldId: Instance["id"],
  name: string,
  fields: readonly FormField[]
) =>
  runStaged("Cannot change the form field.", (accumulator) => {
    const { instances, props } = getState(accumulator);
    let oldName: undefined | string;
    for (const prop of props.values()) {
      if (
        prop.instanceId === fieldId &&
        prop.name === "field" &&
        prop.type === "string"
      ) {
        oldName = prop.value.trim();
      }
    }
    if (oldName === name) {
      return;
    }
    accumulator.execute({
      id: "instances.updateProps",
      input: {
        updates: [
          { instanceId: fieldId, name: "field", type: "string", value: name },
        ],
      },
    });
    const label = instances.get(fieldId)?.label;
    const oldField = fields.find((field) => field.name === oldName);
    const oldLabels = new Set<string>();
    if (oldName !== undefined) {
      oldLabels.add(oldName);
    }
    if (oldField !== undefined) {
      oldLabels.add(oldField.label);
      oldLabels.add(`Field: ${oldField.label}`);
      oldLabels.add(getFieldNavigatorLabel(oldField));
    }
    const newField = fields.find((field) => field.name === name);
    for (const labelId of findFieldLabels(fieldId, instances)) {
      const children: Instance["children"] =
        instances.get(labelId)?.children ?? [];
      if (newField?.consent !== undefined) {
        if (isConsentLabel(children) === false) {
          accumulator.execute({
            id: "instances.setTextContent",
            input: {
              operation: "set",
              instanceId: labelId,
              text: consentLabelExpression,
              mode: "expression",
            },
          });
        }
      } else if (children.every((child) => child.type === "expression")) {
        accumulator.execute({
          id: "instances.setTextContent",
          input: {
            operation: "set",
            instanceId: labelId,
            text: newField?.label ?? name,
            mode: "text",
          },
        });
      }
    }
    if (label === undefined || label.trim() === "" || oldLabels.has(label)) {
      accumulator.execute({
        id: "instances.setLabel",
        input: {
          instanceId: fieldId,
          label:
            newField === undefined ? name : getFieldNavigatorLabel(newField),
        },
      });
    }
  });

/**
 * Where a Join Form's missing part goes back (fork PR 3, P6): the Password
 * Field after the `email` Field, else after the last Field; the Terms line
 * after the first Submit Button, else last in Form Content.
 */
const findJoinPartTarget = (
  rootId: Instance["id"],
  part: "password" | "terms",
  instances: Instances,
  props: Props
): undefined | { parentInstanceId: Instance["id"]; insertIndex: number } => {
  const placed = walkRoot(rootId, instances);
  const after = (found: undefined | Placed) =>
    found === undefined
      ? undefined
      : { parentInstanceId: found.parentId, insertIndex: found.index + 1 };
  if (part === "password") {
    const emailIds = new Set(
      listRootFields(rootId, instances, props).byName.get("email") ?? []
    );
    const email = placed.find(({ id }) => emailIds.has(id));
    if (email !== undefined) {
      return after(email);
    }
    const lastField = placed.findLast(
      ({ id }) => instances.get(id)?.component === fieldComponent
    );
    if (lastField !== undefined) {
      return after(lastField);
    }
  } else {
    const submit = placed.find(
      ({ id }) => instances.get(id)?.component === submitButtonComponent
    );
    if (submit !== undefined) {
      return after(submit);
    }
  }
  const children = placed
    .filter(({ parentId }) => parentId === rootId)
    .map(({ id }) => instances.get(id) as Instance);
  // last in Form Content, else last in the root itself: never inside another
  // child (the card's first child is its heading)
  const container =
    children.find((child) => child.label === "Form Content") ??
    instances.get(rootId);
  if (container === undefined) {
    return;
  }
  return {
    parentInstanceId: container.id,
    insertIndex: container.children.length,
  };
};

/** Where a Join Form's missing part goes back on a two-step root. */
const findStepPartTarget = (
  rootId: Instance["id"],
  part: "password" | "terms",
  instances: Instances,
  props: Props
): undefined | { parentInstanceId: Instance["id"]; insertIndex: number } => {
  if (part === "password") {
    return findStepInsertTarget(rootId, instances, props, 2);
  }
  const tree = stepTreeOf(rootId, instances, props);
  const stepId = tree.formSteps.find((item) => item.step === 1)?.id;
  if (stepId === undefined) {
    return;
  }
  const submit = tree.placed.find(
    ({ id }) =>
      tree.nearestStepOf(id) === stepId &&
      instances.get(id)?.component === submitButtonComponent
  );
  if (submit !== undefined) {
    return { parentInstanceId: submit.parentId, insertIndex: submit.index + 1 };
  }
  return {
    parentInstanceId: stepId,
    insertIndex: instances.get(stepId)?.children.length ?? 0,
  };
};

/**
 * One (two-step forms plan P14, F1): a root's Form Steps unwrapped in tree
 * order, each one's children put where it was, so step 1's come before step
 * 2's. Step 1's Submit Button is deleted when step 2 has one (it keeps the
 * form's own text); otherwise both steps' buttons stay. A step note inside a
 * step is deleted. The root's `step`
 * prop and the variable it reads, `formStep`, are deleted. Nothing when the
 * root has no Form Step and no `step` prop. On the accumulator's state.
 */
export const unwrapFormStepsMutable = (
  accumulator: RuntimeMutationAccumulator,
  rootId: Instance["id"]
) => {
  const first = getState(accumulator);
  const tree = stepTreeOf(rootId, first.instances, first.props);
  const stepOne = tree.formSteps.find(({ step }) => step === 1);
  const stepTwo = tree.formSteps.find(({ step }) => step === 2);
  const buttonsOf = (stepId: Instance["id"]) =>
    tree.placed.flatMap(({ id }) =>
      tree.nearestStepOf(id) === stepId &&
      first.instances.get(id)?.component === submitButtonComponent
        ? [id]
        : []
    );
  if (
    stepOne !== undefined &&
    stepTwo !== undefined &&
    buttonsOf(stepTwo.id).length > 0
  ) {
    const buttons = buttonsOf(stepOne.id);
    if (buttons.length > 0) {
      accumulator.execute({
        id: "instances.delete",
        input: { instanceIds: buttons },
      });
    }
  }
  // the step note Two added, wherever it sits in a step now
  const notes = tree.placed.flatMap(({ id }) =>
    tree.nearestStepOf(id) !== undefined &&
    first.instances.get(id)?.label === STEP_NOTE_LABEL
      ? [id]
      : []
  );
  if (notes.length > 0) {
    accumulator.execute({
      id: "instances.delete",
      input: { instanceIds: notes },
    });
  }
  // outermost first, in tree order: a nested step comes up with its parent's
  // children and is unwrapped in turn
  for (const { id: stepId } of tree.formSteps) {
    const { instances } = getState(accumulator);
    const step = instances.get(stepId);
    const parent = [...instances.values()].find((instance) =>
      instance.children.some(
        (child) => child.type === "id" && child.value === stepId
      )
    );
    if (step === undefined || parent === undefined) {
      continue;
    }
    const at = parent.children.findIndex(
      (child) => child.type === "id" && child.value === stepId
    );
    const moves = step.children.flatMap((child, index) =>
      child.type === "id"
        ? [
            {
              instanceId: child.value,
              parentInstanceId: parent.id,
              insertIndex: at + index,
            },
          ]
        : []
    );
    if (moves.length > 0) {
      accumulator.execute({ id: "instances.move", input: { moves } });
    }
    accumulator.execute({
      id: "instances.delete",
      input: { instanceIds: [stepId] },
    });
  }
  const { props } = getState(accumulator);
  const stepProp = [...props.values()].find(
    (prop) => prop.instanceId === rootId && prop.name === "step"
  );
  if (stepProp !== undefined) {
    accumulator.execute({
      id: "instances.deleteProps",
      input: { deletions: [{ instanceId: rootId, name: "step" }] },
    });
  }
  const dataSources: DataSources = accumulator.state.dataSources ?? new Map();
  const variable = [...dataSources.values()].find(
    (dataSource) =>
      dataSource.type === "variable" &&
      dataSource.scopeInstanceId === rootId &&
      dataSource.name === formStepVariableName
  );
  if (variable !== undefined) {
    accumulator.execute({
      id: "variables.delete",
      input: { dataSourceId: variable.id },
    });
  }
};

/** The variable the root's `step` reads, as the Steps row creates it. */
export const formStepVariableName = "formStep";

/**
 * A + on a missing Password or Terms row: the part back where it goes, as
 * the card lays it out, in one transaction and one undo. Nothing when the
 * part is already there.
 */
export const restoreJoinPart = (
  rootId: Instance["id"],
  part: "password" | "terms"
) => {
  const label = part === "password" ? "Password" : "Terms";
  return runStaged(`Cannot add ${label}.`, (accumulator) => {
    const { instances, props } = getState(accumulator);
    const present = listRootFields(rootId, instances, props);
    if (part === "password" ? present.hasPassword : present.hasTerms) {
      return;
    }
    if (isOrganizeosBlocksEnabled() === false) {
      throw Error(
        `Cannot add ${label}: ${platformName} blocks are not available for this site yet.`
      );
    }
    // a two-step root: the Password at the end of step 2, before its
    // button; the Terms line on step 1, after its button
    const tree = stepTreeOf(rootId, instances, props);
    const target = tree.twoStep
      ? findStepPartTarget(rootId, part, instances, props)
      : findJoinPartTarget(rootId, part, instances, props);
    if (target === undefined) {
      throw Error(`Cannot add ${label}.`);
    }
    const fragment = localStylesFirst(
      renderTemplate(
        part === "password" ? passwordFieldTemplate() : termsLineTemplate(),
        nanoid
      )
    );
    accumulator.execute({
      id: "instances.insertFragment",
      input: {
        parentInstanceId: target.parentInstanceId,
        fragment,
        // reuses the project's tokens as they stand, as a Field's add does
        conflictResolution: "ours",
        insertIndex: target.insertIndex,
      },
      // the runtime's registry has no OrganizeOS metas (ruling data OQ1)
      context: { allowLegacyContentModelWarnings: true },
    });
  });
};
