import { expect, test } from "vitest";
import { descendantComponent, wsComponentMeta } from "@webstudio-is/sdk";
import { animationCanPlayOnCanvasProperty } from "@webstudio-is/sdk/runtime";
import * as components from "./components";
import * as metas from "./metas";
import * as templates from "./templates";

const namespaced = (name: string) => `@organizeos/site-components:${name}`;

// Each word is capitalized or, for an acronym such as RSVP, all capitals.
const labelPattern = /^([A-Z][a-z]+|[A-Z]{2,})( ([A-Z][a-z]+|[A-Z]{2,}))*$/;

test("every component has a meta, and every meta a component", () => {
  expect(Object.keys(metas).sort()).toEqual(Object.keys(components).sort());
});

test("metas are valid, hidden from the Components panel, and labelled", () => {
  for (const [name, meta] of Object.entries(metas)) {
    expect(() => wsComponentMeta.parse(meta), name).not.toThrow();
    expect(meta.category, name).toBe("hidden");
    expect(meta.label, name).toMatch(labelPattern);
  }
  expect(metas.SignupForm.label).toBe("Signup Form");
  expect(metas.SubmitButton.label).toBe("Submit Button");
  expect(metas.RsvpForm.label).toBe("RSVP Form");
});

test("the label pattern allows an all-capitals word, and nothing looser", () => {
  for (const label of ["RSVP Form", "Signup Form", "Field", "Submit Button"]) {
    expect(label).toMatch(labelPattern);
  }
  for (const label of [
    "Signup form",
    "signup Form",
    "RSVP form",
    "R Form",
    "RSVP  Form",
    " RSVP Form",
    "RSVPForm",
    "",
  ]) {
    expect(label).not.toMatch(labelPattern);
  }
});

test("content models keep each part inside its own root", () => {
  expect(metas.SignupForm.contentModel).toEqual({
    category: "instance",
    children: ["instance"],
    descendants: [namespaced("Field"), namespaced("SubmitButton")],
  });
  expect(metas.Field.contentModel).toEqual({
    category: "none",
    children: ["instance"],
    descendants: [
      namespaced("FieldLabel"),
      namespaced("FieldInput"),
      namespaced("FieldMessage"),
    ],
  });
  for (const part of [
    metas.Field,
    metas.FieldLabel,
    metas.FieldInput,
    metas.FieldMessage,
    metas.SubmitButton,
  ]) {
    expect(part.contentModel?.category).toBe("none");
  }
});

test("the RSVP Form keeps its parts inside it, and no other root's", () => {
  expect(metas.RsvpForm.contentModel).toEqual({
    category: "instance",
    children: ["instance"],
    descendants: [
      namespaced("Field"),
      namespaced("SubmitButton"),
      namespaced("Guests"),
      namespaced("ShiftOptions"),
      namespaced("Questions"),
      namespaced("EmailConsent"),
    ],
  });
  expect(metas.RsvpForm.presetStyle).toEqual(metas.SignupForm.presetStyle);
  expect(metas.RsvpForm.icon).toBeDefined();
});

test("every part the RSVP Form lists is a component of the package, under the name it is listed by", () => {
  const listed = metas.RsvpForm.contentModel?.descendants ?? [];
  expect(listed.length).toBeGreaterThan(0);
  for (const name of listed) {
    const short = name.replace(namespaced(""), "");
    expect(name, name).toBe(namespaced(short));
    expect(Object.keys(metas), name).toContain(short);
    expect(Object.keys(components), name).toContain(short);
  }
});

test("the RSVP Form's composite parts: labelled, hidden, and with the content they take", () => {
  expect(metas.Guests.label).toBe("Guests");
  expect(metas.ShiftOptions.label).toBe("Shift Options");
  expect(metas.Questions.label).toBe("Questions");
  expect(metas.EmailConsent.label).toBe("Email Consent");
  // The three that render their own controls take the instances that style
  // them (`ws:descendant`) and nothing else.
  for (const part of [metas.Guests, metas.ShiftOptions, metas.Questions]) {
    expect(part.contentModel).toEqual({
      category: "none",
      children: [descendantComponent],
    });
    expect(part.icon).toBeDefined();
  }
  // Email Consent is labelled by its own children.
  expect(metas.EmailConsent.contentModel).toEqual({
    category: "none",
    children: ["instance", "rich-text"],
  });
  expect(metas.EmailConsent.icon).toBeDefined();
});

test("the composite parts' states and props", () => {
  const invalid = { label: "Invalid", selector: "[data-invalid]" };
  expect(metas.ShiftOptions.states).toEqual([
    { label: "Full", selector: "[data-full]" },
    invalid,
  ]);
  expect(metas.Guests.states).toEqual([invalid]);
  expect(metas.Questions.states).toEqual([invalid]);
  expect(metas.EmailConsent.states).toEqual([invalid]);
  // each part's preset style is the element it renders
  expect(Object.keys(metas.Guests.presetStyle ?? {})).toEqual(["div"]);
  expect(Object.keys(metas.ShiftOptions.presetStyle ?? {})).toEqual(["div"]);
  expect(Object.keys(metas.Questions.presetStyle ?? {})).toEqual(["div"]);
  expect(Object.keys(metas.EmailConsent.presetStyle ?? {})).toEqual(["label"]);
  expect(metas.Guests.initialProps).toEqual([
    "id",
    "class",
    "addLabel",
    "removeLabel",
    "firstNamePlaceholder",
    "lastNamePlaceholder",
  ]);
  expect(metas.ShiftOptions.initialProps).toEqual(["id", "class"]);
  expect(metas.Questions.initialProps).toEqual(["id", "class"]);
  expect(metas.EmailConsent.initialProps).toEqual(["id", "class"]);
  expect(metas.Guests.props).toMatchObject({
    addLabel: { control: "text", defaultValue: "Add a guest" },
    removeLabel: { control: "text", defaultValue: "Remove" },
    firstNamePlaceholder: { control: "text", defaultValue: "First name" },
    lastNamePlaceholder: { control: "text", defaultValue: "Last name" },
  });
  expect(Object.keys(metas.Guests.props ?? {})).toEqual([
    "addLabel",
    "removeLabel",
    "firstNamePlaceholder",
    "lastNamePlaceholder",
  ]);
  expect(metas.ShiftOptions.props).toBeUndefined();
  expect(metas.Questions.props).toBeUndefined();
  expect(metas.EmailConsent.props).toBeUndefined();
});

test("states and prop controls", () => {
  expect(metas.FieldInput.states).toContainEqual({
    label: "Invalid",
    selector: "[data-invalid]",
  });
  expect(metas.SubmitButton.states).toContainEqual({
    label: "Submitting",
    selector: '[data-state="submitting"]',
  });
  const controls = (meta: (typeof metas)[keyof typeof metas]) =>
    Object.fromEntries(
      Object.entries(meta.props ?? {}).map(([name, prop]) => [
        name,
        prop.control,
      ])
    );
  // siteForm marks a site form's block and fieldType, options and required
  // carry a site form's Field definition (builder forms spec 9): the builder
  // draws no row for any of them, and none is an initial prop
  expect(controls(metas.SignupForm)).toEqual({
    record: "text",
    data: "json",
    state: "select",
    action: "radio",
    actionPage: "url",
    siteForm: "text",
  });
  expect(controls(metas.Field)).toEqual({
    field: "text",
    fieldType: "text",
    options: "json",
    required: "boolean",
  });
  expect(metas.Field.initialProps).toEqual(["id", "class", "field"]);
  // the builder's rows read Form, State, Fields (the data prop's row) and
  // After submit, with the Page row drawn by After submit
  expect(metas.SignupForm.initialProps).toEqual([
    "id",
    "class",
    "record",
    "state",
    "data",
    "action",
    "actionPage",
  ]);
  expect(metas.SignupForm.props?.state).toMatchObject({
    defaultValue: "initial",
    options: [
      "initial",
      "submitting",
      "success",
      "confirm-email",
      "error",
      "unavailable",
    ],
  });
  expect(metas.SignupForm.props?.action).toMatchObject({
    defaultValue: "state",
    options: ["state", "page"],
  });
  expect(controls(metas.RsvpForm)).toEqual({
    record: "text",
    data: "json",
    state: "select",
    action: "radio",
    actionPage: "url",
  });
  expect(metas.RsvpForm.initialProps).toEqual([
    "id",
    "class",
    "record",
    "data",
    "state",
    "action",
    "actionPage",
  ]);
  expect(metas.RsvpForm.props?.state).toMatchObject({
    defaultValue: "initial",
    options: [
      "initial",
      "submitting",
      "registered",
      "waitlisted",
      "full",
      "ended",
      "error",
      "unavailable",
    ],
  });
  expect(metas.RsvpForm.props?.action).toMatchObject({
    defaultValue: "state",
    options: ["state", "page"],
  });
});

// The Join Form (builder forms plan 2026-11-15, Task 2): the Signup Form's
// rows, its own states, and two parts that are not Fields.
test("the Join Form, its Password Field and its Terms line", () => {
  expect(metas.JoinForm.label).toBe("Join Form");
  expect(metas.PasswordField.label).toBe("Password Field");
  expect(metas.TermsLine.label).toBe("Terms");
  expect(metas.JoinForm.contentModel).toEqual({
    category: "instance",
    children: ["instance"],
    descendants: [
      namespaced("Field"),
      namespaced("PasswordField"),
      namespaced("TermsLine"),
      namespaced("SubmitButton"),
    ],
  });
  expect(metas.JoinForm.presetStyle).toEqual(metas.SignupForm.presetStyle);
  expect(metas.PasswordField.contentModel).toEqual({
    category: "none",
    children: ["instance"],
    descendants: [
      namespaced("FieldLabel"),
      namespaced("FieldInput"),
      namespaced("FieldMessage"),
    ],
  });
  expect(metas.TermsLine.contentModel).toEqual({
    category: "none",
    children: [],
  });
  expect(metas.PasswordField.props).toBeUndefined();
  expect(metas.TermsLine.props).toBeUndefined();
  expect(metas.PasswordField.initialProps).toEqual(["id", "class"]);
  expect(metas.TermsLine.initialProps).toEqual(["id", "class"]);
  // the rows read Form, State, Fields and After submit, as the Signup Form's
  expect(metas.JoinForm.initialProps).toEqual(metas.SignupForm.initialProps);
  // siteForm is declared, never an initial prop: no row draws it
  expect(metas.JoinForm.initialProps).not.toContain("siteForm");
  expect(metas.JoinForm.props?.siteForm).toMatchObject({
    type: "string",
    required: false,
  });
  expect(
    Object.fromEntries(
      Object.entries(metas.JoinForm.props ?? {}).map(([name, prop]) => [
        name,
        prop.control,
      ])
    )
  ).toEqual({
    record: "text",
    data: "json",
    state: "select",
    action: "radio",
    actionPage: "url",
    siteForm: "text",
  });
  expect(metas.JoinForm.props?.state).toMatchObject({
    defaultValue: "initial",
    options: [
      "initial",
      "submitting",
      "confirm-email",
      "invite-only",
      "error",
      "unavailable",
    ],
    description: "Shown on the canvas",
  });
  expect(metas.JoinForm.props?.action).toMatchObject({
    defaultValue: "state",
    options: ["state", "page"],
  });
  expect(metas.JoinForm.props?.record?.description).toBeUndefined();
  const description = metas.JoinForm.description ?? "";
  expect(description.split(" ").length).toBeLessThanOrEqual(8);
  expect(description).not.toMatch(/[.!?](\s|$)/);
});

test("templates", () => {
  expect(Object.keys(templates)).toEqual([
    "SignupForm",
    "SignupFormInline",
    "SignupFormCard",
    "ContactFormCard",
    "JoinForm",
    "EventList",
    "EventCard",
    "RsvpForm",
    "RotatingTabs",
    "Marquee",
    "ConvergenceField",
    "RichText",
    "ProductGrid",
    "ProductCard",
    "DonationForm",
    "GoalProgress",
  ]);
  for (const template of Object.values(templates)) {
    expect(template.category).toBe("hidden");
  }
  expect(templates.SignupForm.label).toBe("Signup Form");
  expect(templates.SignupFormInline.label).toBe("Signup Form, inline");
  // the forms cards (builder forms spec 5.1): the panel shows them as Email &
  // SMS updates and Contact us, the navigator names of their roots
  expect(templates.SignupFormCard.label).toBe("Signup Form, card");
  expect(templates.ContactFormCard.label).toBe("Signup Form, contact");
  expect(templates.SignupFormCard.description).toBe("Email updates, in a card");
  expect(templates.ContactFormCard.description).toBe(
    "Name, email and message, in a card"
  );
  // Member signup (builder forms spec 10): the Join Form's one template
  expect(templates.JoinForm.label).toBe(metas.JoinForm.label);
  expect(templates.JoinForm.label).toBe("Join Form");
  expect(templates.JoinForm.description).toBe("Member signups, in a card");
  expect(templates.DonationForm.label).toBe("Donation Form");
  expect(templates.DonationForm.description).toBe("Takes a gift on the page");
  expect(templates.GoalProgress.label).toBe("Goal Progress");
  expect(templates.GoalProgress.description).toBe(
    "Shows a fundraiser's progress to its goal"
  );
  expect(templates.EventList.label).toBe("Event List");
  expect(templates.EventCard.label).toBe("Event Card");
  expect(templates.RsvpForm.label).toBe("RSVP Form");
  expect(templates.RotatingTabs.label).toBe("Rotating Tabs");
  expect(templates.Marquee.label).toBe("Marquee");
  expect(templates.ConvergenceField.label).toBe("Convergence Field");
  expect(templates.ProductGrid.label).toBe(metas.ProductGrid.label);
  expect(templates.ProductCard.label).toBe(metas.ProductCard.label);
  // every template's label is the label a designer sees in the panel and the
  // navigator, and a template that is a component's has that component's; a
  // second template of one component adds its variant after a comma
  for (const [name, template] of Object.entries(templates)) {
    const [label, variant, ...rest] = (template.label ?? "").split(", ");
    expect(label, name).toMatch(labelPattern);
    expect(rest, name).toEqual([]);
    if (variant !== undefined) {
      expect(variant, name).toMatch(/^[a-z]+$/);
    }
  }
  expect(templates.SignupFormInline.label).toMatch(
    new RegExp(`^${metas.SignupForm.label}, `)
  );
  expect(templates.RsvpForm.label).toBe(metas.RsvpForm.label);
  expect(templates.ConvergenceField.label).toBe(metas.ConvergenceField.label);
  expect(templates.RichText.label).toBe(metas.RichText.label);
});

// The canvas play flag (spec 4.5, 14.9; field spec 10.4): an Animate Children
// or a Convergence Field plays on the canvas while it, or an instance inside
// it, is selected. Upstream's selection overrides set it from the meta, which
// replaced component hooks in 0.309.0; the builder's
// canvas/organizeos-play-flag.test.ts covers the selections.
test.each(["AnimateChildren", "ConvergenceField"] as const)(
  "%s plays on the canvas while selected",
  (name) => {
    expect(metas[name].selectionReveal).toEqual({
      type: "fixed",
      ancestor: "self",
      prop: animationCanPlayOnCanvasProperty,
      value: true,
    });
    expect(() => wsComponentMeta.parse(metas[name])).not.toThrow();
  }
);

test("no other block sets a selection override", () => {
  expect(
    Object.entries(metas).flatMap(([name, meta]) =>
      meta.selectionReveal === undefined ? [] : [name]
    )
  ).toEqual(["AnimateChildren", "ConvergenceField"]);
});

// The builder's panels show options, not explanations: a template's
// description is its card's tooltip in the Components panel, a short phrase.
test("every template's card tooltip is a short phrase: a few words, no sentence", () => {
  for (const [name, template] of Object.entries(templates)) {
    expect(template.description, name).toEqual(expect.any(String));
    expect(template.description?.split(" ").length, name).toBeLessThanOrEqual(
      8
    );
    // no sentence: no full stop, exclamation or question mark ending one
    expect(template.description, name).not.toMatch(/[.!?](\s|$)/);
  }
});

// A prop's description is its Settings label's tooltip: the unit and range,
// a few words, or nothing where the label says it.
test("the blocks' Settings tooltips that were paragraphs are a few words, or none", () => {
  const tooltips = (
    meta: (typeof metas)[keyof typeof metas],
    names: string[]
  ) =>
    Object.fromEntries(
      names.map((name) => [name, meta.props?.[name]?.description])
    );
  expect(
    tooltips(metas.SignupForm, [
      "record",
      "data",
      "state",
      "action",
      "actionPage",
    ])
  ).toEqual({
    // a picker now, whose label says it
    record: undefined,
    data: undefined,
    state: "Shown on the canvas",
    // its options say it
    action: undefined,
    // the page After submit opens: its label says it
    actionPage: undefined,
  });
  // a select of the form's fields, whose options say it
  expect(tooltips(metas.Field, ["field"])).toEqual({ field: undefined });
  expect(
    tooltips(metas.RsvpForm, [
      "record",
      "data",
      "state",
      "action",
      "actionPage",
    ])
  ).toEqual({
    record: undefined,
    data: undefined,
    state: "Shown on the canvas",
    action: "Registered state, or a page",
    actionPage: undefined,
  });
  expect(
    tooltips(metas.ConvergenceField, [
      "shape",
      "density",
      "focusX",
      "focusY",
      "zoneWidth",
      "zoneHeight",
      "innerColor",
      "outerColor",
      "motion",
    ])
  ).toEqual({
    shape: "Band 3:1, Wide 16:9, Panel 2:1, Square 1:1, Tall 3:4",
    density: "24–96 field units",
    focusX: "10–90 %",
    focusY: "10–90 %",
    zoneWidth: "10–90 %",
    zoneHeight: "10–90 %",
    innerColor: "Near the clear zone",
    outerColor: "At the edges",
    motion: "Settle: arms turn into place on scroll",
  });
  expect(tooltips(metas.RotationControl, ["interval", "fade"])).toEqual({
    interval: "3–20 s",
    fade: "0–600 ms",
  });
  expect(tooltips(metas.Marquee, ["speed", "direction"])).toEqual({
    speed: "10–200 px/s",
    // left or right: its options say it
    direction: undefined,
  });
  expect(tooltips(metas.RichText, ["value"])).toEqual({
    value: "A rich-text field's nodes",
  });
  expect(metas.AnimateChildren.description).toBe(
    "Animates each child on scroll"
  );
  expect(metas.Marquee.description).toBe("Drifts its items in a loop");
  expect(metas.RichText.description).toBe("A collection item's rich text");
});

test("the Rotation Control: hidden, childless, a button, with its props, Fade among them", () => {
  const meta = metas.RotationControl;
  expect(meta.label).toBe("Rotation Control");
  expect(meta.icon).toBeDefined();
  // upstream's Tabs takes only `instance` children
  expect(meta.contentModel).toEqual({ category: "instance", children: [] });
  expect(Object.keys(meta.presetStyle ?? {})).toEqual(["button"]);
  expect(meta.initialProps).toEqual([
    "id",
    "class",
    "interval",
    "fade",
    "pauseLabel",
    "playLabel",
  ]);
  expect(meta.props).toMatchObject({
    interval: { type: "number", control: "number", defaultValue: 5.5 },
    fade: { type: "number", control: "number", defaultValue: 250 },
    pauseLabel: { type: "string", control: "text", defaultValue: "Pause" },
    playLabel: { type: "string", control: "text", defaultValue: "Play" },
    value: { type: "string", control: "text" },
    onValueChange: { type: "action", control: "action" },
  });
  expect(Object.keys(meta.props ?? {})).toEqual([
    "interval",
    "fade",
    "pauseLabel",
    "playLabel",
    "value",
    "onValueChange",
  ]);
});

test("the Marquee: its parts, their content models, preset styles and props", () => {
  expect(metas.Marquee.label).toBe("Marquee");
  expect(metas.MarqueePauseButton.label).toBe("Marquee Pause Button");
  expect(metas.MarqueeTrack.label).toBe("Marquee Track");
  for (const meta of [
    metas.Marquee,
    metas.MarqueePauseButton,
    metas.MarqueeTrack,
  ]) {
    expect(meta.icon).toBeDefined();
  }
  expect(metas.Marquee.contentModel).toEqual({
    category: "instance",
    children: [namespaced("MarqueePauseButton"), namespaced("MarqueeTrack")],
  });
  expect(metas.MarqueePauseButton.contentModel).toEqual({
    category: "none",
    children: [],
  });
  expect(metas.MarqueeTrack.contentModel).toEqual({
    category: "none",
    children: ["instance"],
  });
  expect(Object.keys(metas.Marquee.presetStyle ?? {})).toEqual(["div"]);
  expect(Object.keys(metas.MarqueePauseButton.presetStyle ?? {})).toEqual([
    "button",
  ]);
  expect(Object.keys(metas.MarqueeTrack.presetStyle ?? {})).toEqual(["div"]);

  expect(metas.Marquee.initialProps).toEqual([
    "id",
    "class",
    "speed",
    "direction",
  ]);
  expect(metas.Marquee.props).toMatchObject({
    speed: { type: "number", control: "number", defaultValue: 40 },
    direction: { type: "string", control: "radio", options: ["left", "right"] },
  });
  // unset, the runtime follows the reading direction (spec 12.11)
  expect(metas.Marquee.props?.direction).not.toHaveProperty("defaultValue");
  expect(Object.keys(metas.Marquee.props ?? {})).toEqual([
    "speed",
    "direction",
  ]);

  // the labels are the button's, the part that renders them (amendment 5)
  expect(metas.MarqueePauseButton.initialProps).toEqual([
    "id",
    "class",
    "pauseLabel",
    "playLabel",
  ]);
  expect(metas.MarqueePauseButton.props).toMatchObject({
    pauseLabel: { type: "string", control: "text", defaultValue: "Pause" },
    playLabel: { type: "string", control: "text", defaultValue: "Play" },
  });
  expect(Object.keys(metas.MarqueePauseButton.props ?? {})).toEqual([
    "pauseLabel",
    "playLabel",
  ]);
  expect(metas.MarqueeTrack.initialProps).toEqual(["id", "class"]);
  expect(metas.MarqueeTrack.props).toBeUndefined();
});

test("every part the Marquee lists is a component of the package, under the name it is listed by", () => {
  const listed = metas.Marquee.contentModel?.children ?? [];
  expect(listed).toHaveLength(2);
  for (const name of listed) {
    const short = name.replace(namespaced(""), "");
    expect(name, name).toBe(namespaced(short));
    expect(Object.keys(metas), name).toContain(short);
    expect(Object.keys(components), name).toContain(short);
  }
});

test("the Convergence Field: a section root that takes any children, its preset, props and defaults", () => {
  const meta = metas.ConvergenceField;
  expect(meta.label).toBe("Convergence Field");
  expect(meta.icon).toBeDefined();
  expect(meta.contentModel).toEqual({
    category: "instance",
    children: ["instance"],
  });
  // the field's containing block and stacking context (spec 4.1)
  expect(Object.keys(meta.presetStyle ?? {})).toEqual(["div"]);
  expect(meta.presetStyle?.div).toEqual(
    expect.arrayContaining([
      { property: "position", value: { type: "keyword", value: "relative" } },
      { property: "isolation", value: { type: "keyword", value: "isolate" } },
    ])
  );
  expect(meta.initialProps).toEqual([
    "id",
    "class",
    "shape",
    "density",
    "focusX",
    "focusY",
    "zoneWidth",
    "zoneHeight",
    "innerColor",
    "outerColor",
    "motion",
  ]);
  expect(meta.props).toMatchObject({
    shape: {
      type: "string",
      control: "select",
      options: ["Band", "Wide", "Panel", "Square", "Tall"],
      defaultValue: "Band",
    },
    density: { type: "number", control: "number", defaultValue: 40 },
    focusX: { type: "number", control: "number", defaultValue: 50 },
    focusY: { type: "number", control: "number", defaultValue: 50 },
    zoneWidth: { type: "number", control: "number", defaultValue: 60 },
    zoneHeight: { type: "number", control: "number", defaultValue: 50 },
    innerColor: { type: "string", control: "color", defaultValue: "#3FC9E0" },
    outerColor: { type: "string", control: "color", defaultValue: "#F4EFE6" },
    motion: {
      type: "string",
      control: "radio",
      options: ["None", "Settle"],
      defaultValue: "None",
    },
  });
  expect(Object.keys(meta.props ?? {})).toEqual(meta.initialProps?.slice(2));
  // Density is the spacing in box units, the same on every Shape (amendment 2)
  expect(meta.props?.density?.description).toMatch(/units/);
});

test("the Share Code Carrier: hidden, a div that takes any children, with no props of its own", () => {
  const meta = metas.ShareCodeCarrier;
  expect(meta.category).toBe("hidden");
  expect(meta.label).toBe("Share Code Carrier");
  expect(meta.description).toMatch(/share code/);
  expect(meta.contentModel).toEqual({
    category: "instance",
    children: ["instance"],
  });
  expect(Object.keys(meta.presetStyle ?? {})).toEqual(["div"]);
  expect(meta.initialProps).toEqual(["id", "class"]);
  expect(meta.props).toBeUndefined();
  // a component, never a template: the Event List and Event Card use it
  expect(Object.keys(templates)).not.toContain("ShareCodeCarrier");
  expect(Object.keys(components)).toContain("ShareCodeCarrier");
});

test("the Rich Text: hidden, styled by descendants only, its root laid out as its content, one json prop", () => {
  const meta = metas.RichText;
  expect(meta.category).toBe("hidden");
  expect(meta.label).toBe("Rich Text");
  expect(meta.icon).toBeDefined();
  expect(meta.contentModel).toEqual({
    category: "instance",
    children: [descendantComponent],
  });
  expect(meta.presetStyle).toEqual({
    div: [
      { property: "display", value: { type: "keyword", value: "contents" } },
    ],
  });
  expect(meta.initialProps).toEqual(["id", "class", "value"]);
  expect(meta.props).toEqual({
    value: expect.objectContaining({
      type: "json",
      control: "json",
      required: false,
    }),
  });
  expect(Object.keys(components)).toContain("RichText");
});

test("the Price: hidden, a span that takes no children, with cents and currency", () => {
  const meta = metas.Price;
  expect(meta.category).toBe("hidden");
  expect(meta.label).toBe("Price");
  expect(meta.contentModel).toEqual({ category: "instance", children: [] });
  expect(Object.keys(meta.presetStyle ?? {})).toEqual(["span"]);
  expect(meta.initialProps).toEqual(["id", "class", "cents", "currency"]);
  expect(meta.props).toEqual({
    cents: expect.objectContaining({ type: "number", required: false }),
    currency: expect.objectContaining({
      type: "string",
      required: false,
      defaultValue: "USD",
    }),
  });
  expect(Object.keys(components)).toContain("Price");
  expect(Object.keys(templates)).not.toContain("Price");
});

test("the Product Grid and Product Card roots: hidden divs that take any children, with their rows", () => {
  for (const meta of [metas.ProductGrid, metas.ProductCard]) {
    expect(meta.category).toBe("hidden");
    expect(meta.contentModel).toEqual({
      category: "instance",
      children: ["instance"],
    });
    expect(Object.keys(meta.presetStyle ?? {})).toEqual(["div"]);
  }
  expect(metas.ProductGrid.label).toBe("Product Grid");
  expect(metas.ProductCard.label).toBe("Product Card");
  expect(metas.ProductGrid.initialProps).toEqual([
    "id",
    "class",
    "show",
    "columns",
  ]);
  expect(metas.ProductGrid.props).toEqual({
    columns: expect.objectContaining({
      type: "string",
      control: "select",
      options: ["2", "3", "4"],
      defaultValue: "3",
      label: "Columns",
    }),
    show: expect.objectContaining({
      type: "string",
      control: "select",
      options: ["3", "4", "6", "8", "12", "All"],
      label: "Show",
    }),
  });
  expect(metas.ProductCard.initialProps).toEqual(["id", "class", "product"]);
  expect(metas.ProductCard.props).toEqual({
    product: expect.objectContaining({
      type: "string",
      control: "text",
      label: "Product",
    }),
  });
  // no row tooltips: the labels say it
  for (const meta of [metas.ProductGrid, metas.ProductCard]) {
    for (const [name, prop] of Object.entries(meta.props ?? {})) {
      expect(prop.description, name).toBeUndefined();
    }
  }
});
