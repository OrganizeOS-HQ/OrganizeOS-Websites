import { nanoid } from "nanoid";
import {
  type DataSources,
  type Instance,
  type Instances,
  type Props,
  decodeDataVariableId,
  encodeDataSourceVariable,
} from "@webstudio-is/sdk";
import { renderTemplate } from "@webstudio-is/template";
import {
  formStepTemplate,
  stepNoteTemplate,
} from "@organizeos/site-components/form-step-template";
import type { RuntimeMutationAccumulator } from "~/shared/instance-utils/data";
import { $isContentMode } from "~/shared/nano-states/misc";
import { $instances, $props } from "~/shared/sync/data-stores";
import {
  fieldComponent,
  findStepInsertTarget,
  formStepVariableName,
  getState,
  joinFormComponent,
  listRootFields,
  passwordFieldComponent,
  runStaged,
  stepTreeOf,
  submitButtonComponent,
  termsLineComponent,
  unwrapFormStepsMutable,
} from "./signup-fields";

/**
 * OrganizeOS fork: a site form's two steps, in place (docs/ORGANIZEOS-FORK.md
 * section 9, "Form Step"; two-step forms plan, Fork 1, P14 and P15). A root is
 * two-step while it holds a Form Step whose `step` is 2. The Steps row's
 * writes (Two wraps, One unwraps) and the Fields list's move across the
 * Step 2 divider, each one transaction and one undo.
 */

/** What the Error box is called in the navigator, as the templates label it. */
const ERROR_BOX_LABEL = "Error";

/** The text Two gives step 1's Submit Button (owner answer, 2026-12-14). */
export const NEXT_BUTTON_TEXT = "Next";

/**
 * A root's steps as the Settings rows read them: whether it is two-step, its
 * first Form Step of each number, and the variable its `step` reads when it
 * is that variable alone.
 */
export const rootStepsOf = (
  rootId: Instance["id"],
  instances: Instances,
  props: Props
) => {
  const tree = stepTreeOf(rootId, instances, props);
  const stepProp = [...props.values()].find(
    (prop) => prop.instanceId === rootId && prop.name === "step"
  );
  const identifier =
    stepProp?.type === "expression" ? stepProp.value.trim() : undefined;
  const variableId =
    identifier !== undefined && /^[\w$]+$/.test(identifier)
      ? decodeDataVariableId(identifier)
      : undefined;
  return {
    twoStep: tree.twoStep,
    hasSteps: tree.formSteps.length > 0,
    stepOne: tree.formSteps.find(({ step }) => step === 1)?.id,
    stepTwo: tree.formSteps.find(({ step }) => step === 2)?.id,
    variableId,
  };
};

/** The child of `container` that is `id` or holds it. */
const holdingChildIndex = (
  container: Instance,
  id: Instance["id"],
  parentOf: Map<Instance["id"], Instance["id"]>
) => {
  let current: Instance["id"] | undefined = id;
  while (current !== undefined) {
    const at = container.children.findIndex(
      (child) => child.type === "id" && child.value === current
    );
    if (at !== -1) {
      return at;
    }
    current = parentOf.get(current);
  }
  return -1;
};

const insertFormStep = (
  accumulator: RuntimeMutationAccumulator,
  parentInstanceId: Instance["id"],
  insertIndex: number,
  step: 1 | 2
) => {
  const result = accumulator.execute({
    id: "instances.insertFragment",
    input: {
      parentInstanceId,
      fragment: renderTemplate(formStepTemplate(step), nanoid),
      insertIndex,
    },
    // the runtime's registry has no OrganizeOS metas (ruling data OQ1)
    context: { allowLegacyContentModelWarnings: true },
  });
  const [id] = result.rootInstanceIds;
  if (id === undefined) {
    throw Error("Cannot change the steps.");
  }
  return id;
};

const indexIn = (
  instances: Instances,
  parentId: Instance["id"],
  id: Instance["id"]
) =>
  instances
    .get(parentId)
    ?.children.findIndex(
      (child) => child.type === "id" && child.value === id
    ) ?? -1;

/**
 * Two (plan P14 with F1): in the closest container holding the root's Fields
 * and Submit Button, Form Step 1 takes the contiguous children from the first
 * that holds a Field through the one that holds the Submit Button, plus the
 * Terms line, with every element between them; the Error box stays out,
 * directly after the two steps, so it shows on either. Form Step 2 follows
 * with a copy of the button, which keeps the form's own text; step 1's
 * button reads "Next". Step 1 keeps the Email Field (the first Field when
 * none is keyed email); the other Fields move to step 2, in order, then a
 * Join Form's Password Field, before its button. On a Signup Form, step 1 ends with the step note. `step` is bound to a new variable, `formStep` (1), scoped to
 * the root. A two-step root is left as it is; Form Steps of another shape
 * are unwrapped first.
 */
export const wrapFormStepsMutable = (
  accumulator: RuntimeMutationAccumulator,
  rootId: Instance["id"]
) => {
  {
    const { instances, props } = getState(accumulator);
    const tree = stepTreeOf(rootId, instances, props);
    if (tree.twoStep) {
      return;
    }
    if (tree.formSteps.length > 0) {
      unwrapFormStepsMutable(accumulator, rootId);
    }
  }
  const { instances, props } = getState(accumulator);
  const tree = stepTreeOf(rootId, instances, props);
  const parentOf = new Map(
    tree.placed.map(({ id, parentId }) => [id, parentId])
  );
  const ofComponent = (component: string) =>
    tree.placed.flatMap(({ id }) =>
      instances.get(id)?.component === component ? [id] : []
    );
  const fields = ofComponent(fieldComponent);
  const [button] = ofComponent(submitButtonComponent);
  const [terms] = ofComponent(termsLineComponent);
  const [password] = ofComponent(passwordFieldComponent);
  if (fields.length === 0 || button === undefined) {
    throw Error("Two steps need a Field and a Submit Button.");
  }
  // the closest container that holds every Field, the button and the Terms
  // line: the deepest ancestor of the first Field that holds them all
  const parts = [...fields, button, ...(terms === undefined ? [] : [terms])];
  const ancestorsOf = (id: Instance["id"]) => {
    const list: Instance["id"][] = [];
    let current = parentOf.get(id);
    while (current !== undefined) {
      list.push(current);
      current = current === rootId ? undefined : parentOf.get(current);
    }
    return list;
  };
  const containerId = ancestorsOf(parts[0]).find((candidate) =>
    parts.every((part) => ancestorsOf(part).includes(candidate))
  );
  const container =
    containerId === undefined ? undefined : instances.get(containerId);
  if (container === undefined) {
    throw Error("Cannot change the steps.");
  }
  const fieldIndexes = fields.map((id) =>
    holdingChildIndex(container, id, parentOf)
  );
  const buttonIndex = holdingChildIndex(container, button, parentOf);
  const from = Math.min(...fieldIndexes, buttonIndex);
  const to = Math.max(...fieldIndexes, buttonIndex);
  const stepOneIds: Instance["id"][] = [];
  const errorIds: Instance["id"][] = [];
  container.children.forEach((child, index) => {
    if (child.type !== "id" || index < from || index > to) {
      return;
    }
    if (instances.get(child.value)?.label === ERROR_BOX_LABEL) {
      errorIds.push(child.value);
    } else {
      stepOneIds.push(child.value);
    }
  });
  if (terms !== undefined) {
    const termsIndex = holdingChildIndex(container, terms, parentOf);
    const termsChild = container.children[termsIndex];
    if (
      termsChild?.type === "id" &&
      stepOneIds.includes(termsChild.value) === false
    ) {
      stepOneIds.push(termsChild.value);
    }
  }

  const stepOne = insertFormStep(accumulator, container.id, from, 1);
  accumulator.execute({
    id: "instances.move",
    input: {
      moves: stepOneIds.map((instanceId) => ({
        instanceId,
        parentInstanceId: stepOne,
        position: "end" as const,
      })),
    },
  });
  const stepTwo = insertFormStep(
    accumulator,
    container.id,
    indexIn(getState(accumulator).instances, container.id, stepOne) + 1,
    2
  );
  accumulator.execute({
    id: "instances.clone",
    input: {
      sourceInstanceId: button,
      targetParentInstanceId: stepTwo,
      insertIndex: 0,
    },
    context: { allowLegacyContentModelWarnings: true },
  });
  accumulator.execute({
    id: "instances.setTextContent",
    input: {
      operation: "set",
      instanceId: button,
      text: NEXT_BUTTON_TEXT,
      mode: "text",
    },
  });
  // a Signup Form's step 1 says that going on saves the address; One
  // removes the line (owner answer, 2026-12-16)
  if (instances.get(rootId)?.component !== joinFormComponent) {
    accumulator.execute({
      id: "instances.insertFragment",
      input: {
        parentInstanceId: stepOne,
        fragment: renderTemplate(stepNoteTemplate(), nanoid),
        insertIndex:
          getState(accumulator).instances.get(stepOne)?.children.length ?? 0,
      },
      context: { allowLegacyContentModelWarnings: true },
    });
  }
  // Step 1 keeps Email (the first Field when none is keyed email); every
  // other Field goes to step 2, in order, before a Join Form's Password
  // Field and the button (owner answer, 2026-12-16)
  const keyOf = (fieldId: Instance["id"]) =>
    [...props.values()].find(
      (prop) => prop.instanceId === fieldId && prop.name === "field"
    )?.value;
  const emails = fields.filter((id) => keyOf(id) === "email");
  const kept = new Set(emails.length > 0 ? emails : fields.slice(0, 1));
  const toStepTwo = [
    ...fields.filter((id) => kept.has(id) === false),
    ...(password === undefined ? [] : [password]),
  ];
  if (toStepTwo.length > 0) {
    accumulator.execute({
      id: "instances.move",
      input: {
        moves: toStepTwo.map((instanceId, index) => ({
          instanceId,
          parentInstanceId: stepTwo,
          insertIndex: index,
        })),
      },
    });
  }
  if (errorIds.length > 0) {
    const after =
      indexIn(getState(accumulator).instances, container.id, stepTwo) + 1;
    accumulator.execute({
      id: "instances.move",
      input: {
        moves: errorIds.map((instanceId, index) => ({
          instanceId,
          parentInstanceId: container.id,
          insertIndex: after + index,
        })),
      },
    });
  }

  // the canvas's Show reads `formStep`, as the State row reads `formState`
  const dataSources: DataSources = accumulator.state.dataSources ?? new Map();
  let variableId = [...dataSources.values()].find(
    (dataSource) =>
      dataSource.type === "variable" &&
      dataSource.scopeInstanceId === rootId &&
      dataSource.name === formStepVariableName
  )?.id;
  if (variableId === undefined) {
    variableId = accumulator.execute({
      id: "variables.create",
      input: {
        scopeInstanceId: rootId,
        name: formStepVariableName,
        value: { type: "number", value: 1 },
      },
    }).dataSourceId;
  }
  accumulator.execute({
    id: "instances.bindProps",
    input: {
      bindings: [
        {
          instanceId: rootId,
          name: "step",
          binding: {
            type: "expression",
            value: encodeDataSourceVariable(variableId),
          },
        },
      ],
    },
  });
};

/**
 * The Steps row's write: Two or One, one transaction and one undo. Never in
 * content mode, which edits text only.
 */
export const setFormSteps = async (rootId: Instance["id"], steps: 1 | 2) => {
  if ($isContentMode.get()) {
    return false;
  }
  return runStaged("Cannot change the steps.", (accumulator) => {
    if (steps === 2) {
      wrapFormStepsMutable(accumulator, rootId);
    } else {
      unwrapFormStepsMutable(accumulator, rootId);
    }
  });
};

/**
 * Whether a field may be on `step` (spec 5, plan P15 and F7): Email never on
 * step 2, and no SMS opt-in (`smsKeys`) on an earlier step than Phone, read
 * on the list the move would leave.
 */
export const mayMoveToStep = ({
  key,
  step,
  keySteps,
  smsKeys = [],
}: {
  key: string;
  step: 1 | 2;
  keySteps: ReadonlyMap<string, 1 | 2>;
  smsKeys?: readonly string[];
}) => {
  if (key === "email" && step === 2) {
    return false;
  }
  const after = new Map(keySteps).set(key, step);
  const phone = after.get("phone");
  return smsKeys.every((sms) => {
    const smsStep = after.get(sms);
    return smsStep === undefined || phone === undefined || smsStep >= phone;
  });
};

/**
 * A row dropped in a step of a two-step root's Fields list (plan P15): the
 * key's first Field moves into that step, before `beforeKey`'s Field when it
 * is on that step, else after the step's last Field, else before its Submit
 * Button. A forbidden drop (mayMoveToStep) writes nothing and resolves false.
 * One undo.
 */
export const moveSiteFieldToStep = async (
  rootId: Instance["id"],
  key: string,
  step: 1 | 2,
  beforeKey?: string,
  { smsKeys = [] }: { smsKeys?: readonly string[] } = {}
) => {
  const rootFields = listRootFields(rootId, $instances.get(), $props.get());
  if (
    rootFields.twoStep === false ||
    mayMoveToStep({
      key,
      step,
      keySteps: rootFields.keySteps ?? new Map(),
      smsKeys,
    }) === false
  ) {
    return false;
  }
  return runStaged("Cannot move the field.", (accumulator) => {
    const { instances, props } = getState(accumulator);
    const tree = stepTreeOf(rootId, instances, props);
    const { byName } = listRootFields(rootId, instances, props);
    const stepId = tree.formSteps.find((item) => item.step === step)?.id;
    const movingId = byName.get(key)?.[0];
    if (stepId === undefined || movingId === undefined) {
      return;
    }
    const before =
      beforeKey === undefined
        ? undefined
        : (byName.get(beforeKey) ?? []).find(
            (id) => id !== movingId && tree.nearestStepOf(id) === stepId
          );
    let target: { parentInstanceId: Instance["id"]; insertIndex: number };
    const beforePlace = tree.placed.find(({ id }) => id === before);
    if (beforePlace !== undefined) {
      target = {
        parentInstanceId: beforePlace.parentId,
        insertIndex: beforePlace.index,
      };
    } else {
      const found = findStepInsertTarget(rootId, instances, props, step, {
        exclude: movingId,
      });
      if (found === undefined) {
        return;
      }
      target = found;
    }
    accumulator.execute({
      id: "instances.move",
      input: {
        moves: [
          {
            instanceId: movingId,
            parentInstanceId: target.parentInstanceId,
            insertIndex: target.insertIndex,
          },
        ],
      },
    });
  });
};
