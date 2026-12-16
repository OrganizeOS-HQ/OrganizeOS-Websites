import { css, PlaceholderValue, ws } from "@webstudio-is/template";
import { organizeos } from "../shared/proxy";

/**
 * A Form Step, as the builder's Steps row inserts it: `step` 1 or 2,
 * labelled "Step 1" or "Step 2" in the navigator, with no children (the row
 * moves the Fields and the button into it). Its layout is its meta's preset,
 * `display: contents`. A function: each call is a tree of its own. Not in
 * `templates.ts`, since every export there is registered as a template.
 *
 * Template-only: nothing a published site's copy of the package reaches
 * imports this file.
 */
export const formStepTemplate = (step: 1 | 2) => (
  <organizeos.FormStep ws:label={`Step ${step}`} step={step} />
);

/** What the step note is called in the navigator: One finds it by this. */
export const STEP_NOTE_LABEL = "Step note";

/**
 * The step note, as Two adds it under step 1's button on a Signup Form: a
 * line of the designer's to edit, saying that going on saves the address. It
 * never names the button, whose text is the designer's too. A full row in a
 * wrapping row. A function: each call is a tree of its own.
 */
export const stepNoteTemplate = () => (
  <ws.element
    ws:tag="p"
    ws:label={STEP_NOTE_LABEL}
    ws:style={css`
      flex-basis: 100%;
      margin: 0;
      font-size: 13px;
      line-height: 1.4;
    `}
  >
    {new PlaceholderValue("Your email is saved when you continue.")}
  </ws.element>
);
