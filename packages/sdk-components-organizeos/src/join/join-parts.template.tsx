import { css, PlaceholderValue } from "@webstudio-is/template";
import {
  fieldToken,
  formIntroToken,
  inputToken,
  messageToken,
} from "../shared/form-tokens";
import { organizeos } from "../shared/proxy";
import { cardInputStyle } from "../signup-form.template";

/**
 * The Join Form's two parts that are not Fields, as the Member signup card
 * lays them out: the trees the card uses and the builder puts back when one
 * is missing, so the two are the same. Functions: each call is a tree of its
 * own. Not in `templates.ts`, since every export there is registered as a
 * template.
 *
 * Template-only: nothing a published site's copy of the package reaches
 * imports this file.
 */

/**
 * The Password Field: the full row of the card's wrapping Form Content, its
 * input sized as the card's other inputs. It takes no form field.
 */
export const passwordFieldTemplate = () => (
  <organizeos.PasswordField
    ws:label="Password"
    ws:tokens={[fieldToken]}
    ws:style={css`
      flex: 1 1 100%;
    `}
  >
    <organizeos.FieldLabel>
      {new PlaceholderValue("Password")}
    </organizeos.FieldLabel>
    <organizeos.FieldInput ws:tokens={[inputToken]} ws:style={cardInputStyle} />
    <organizeos.FieldMessage ws:tokens={[messageToken]} />
  </organizeos.PasswordField>
);

/**
 * The Terms line: a full line of the card's Form Content, under the Submit
 * Button. Its sentence and links are the component's own, so it has no
 * children and no props.
 */
export const termsLineTemplate = () => (
  <organizeos.TermsLine
    ws:label="Terms"
    ws:tokens={[formIntroToken]}
    ws:style={css`
      flex-basis: 100%;
    `}
  />
);
