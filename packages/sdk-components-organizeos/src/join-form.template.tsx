import {
  ActionValue,
  css,
  expression,
  PlaceholderValue,
  Variable,
  ws,
  type TemplateMeta,
} from "@webstudio-is/template";
import {
  buttonToken,
  errorMessageToken,
  formCardToken,
  formHeadingToken,
  formIntroToken,
  successMessageToken,
} from "./shared/form-tokens";
import { organizeos } from "./shared/proxy";
import {
  passwordFieldTemplate,
  termsLineTemplate,
} from "./join/join-parts.template";
import { box, cardField, contentShow, errorBox } from "./signup-form.template";

/**
 * Member signup (builder forms spec 5.2, 5.3 and 10): the Join Form in look
 * A's card. A heading and an Intro sit above Form Content, which holds Full
 * name, Email and the Password Field, then the Error box, the Submit Button
 * and the Terms line under it. Full name and Email are a site form's Fields;
 * the insert creates their membership form and marks the root (`siteForm`,
 * `record`), and fills the org's name into the Intro. Password and Terms are
 * never a form's fields. A function: each call has a `formState` of its own.
 */
export const joinFormCardTemplate = () => {
  const formState = new Variable("formState", "initial");
  return (
    <organizeos.JoinForm
      ws:label="Member signup"
      state={expression`${formState}`}
      onStateChange={
        new ActionValue(["state"], expression`${formState} = state`)
      }
      ws:tokens={[formCardToken]}
      ws:style={css`
        display: flex;
        flex-direction: column;
        gap: 16px;
      `}
    >
      <ws.element ws:tag="h2" ws:tokens={[formHeadingToken]}>
        {new PlaceholderValue("Become a member")}
      </ws.element>
      <ws.element ws:tag="p" ws:label="Intro" ws:tokens={[formIntroToken]}>
        {new PlaceholderValue("Join us.")}
      </ws.element>
      <ws.element
        ws:tag="div"
        ws:label="Form Content"
        ws:show={contentShow(formState)}
        ws:style={css`
          display: flex;
          flex-wrap: wrap;
          gap: 12px;
        `}
      >
        {cardField({
          name: "name",
          label: "Full name",
          type: "text",
          required: true,
        })}
        {cardField({
          name: "email",
          label: "Email",
          type: "email",
          required: true,
        })}
        {passwordFieldTemplate()}
        {errorBox(formState, { inline: true })}
        <organizeos.SubmitButton
          ws:tokens={[buttonToken]}
          ws:style={css`
            width: 100%;
            min-height: 48px;
          `}
        >
          {new PlaceholderValue("Join")}
        </organizeos.SubmitButton>
        {termsLineTemplate()}
      </ws.element>
      {box(
        expression`${formState} === 'confirm-email'`,
        "Check your email",
        "Check your email to finish joining.",
        successMessageToken
      )}
      {box(
        expression`${formState} === 'invite-only'`,
        "Invite only",
        "This organization takes new members by invitation only.",
        errorMessageToken
      )}
      {box(
        expression`${formState} === 'unavailable'`,
        "Unavailable",
        "Joining is not available right now.",
        errorMessageToken
      )}
    </organizeos.JoinForm>
  );
};

export const meta: TemplateMeta = {
  category: "hidden",
  label: "Join Form",
  description: "Member signups, in a card",
  template: joinFormCardTemplate(),
};
