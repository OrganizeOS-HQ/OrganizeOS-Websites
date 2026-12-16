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
