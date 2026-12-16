> Copied unchanged from `client/tests/fixtures/site-components/` in OrganizeOS-HQ/OrganizeOS (commit 39ce1bbe3): change both copies together.
>
> `rich-text.json` and `preview-assertion.json` were copied later, from commit 826b5a764 (where `rich-text.json` last changed in 35d7867ec and `preview-assertion.json` in 5a9d4789c). `products.json` and its bullet below were copied from commit 7a61c6866, where `products.json` last changed. `fundraisers.json`, `give-embed-fonts.json` and `give-embed-messages.json` and their bullets below were copied from commit 512a4ab12, for the Giving blocks. The `member-signups/` folder and its two bullets below were copied from commit d6a2f2886 (where the folder last changed in eb456435f), for the Join Form. `forms.json` (its sixth and seventh forms are two-step), the `signups/` and `member-signups/` `request-start.json`, `request-finish.json` and `response-continue.json`, and the signups and member-signups bullets below were copied from commit dbf5edec2, where they last changed, for the two-step forms. Before each fork PR, `diff -r` this folder against the platform's to find drift.

# Site component contract fixtures

The request and response bodies of the endpoints the Website builder's
OrganizeOS blocks call, and of the `/v1` reads they bind to. Spec:
`docs/superpowers/specs/2026-10-01-website-builder-platform-components-design.md`
(section 6); plan:
`docs/superpowers/plans/2026-10-02-website-builder-signup-form.md`.

These files are the bytes both repositories build to. The platform's route tests
replay them and `client/tests/lib/public/site/site-components-contract.test.ts`
pins their shapes. The builder fork copies them, unchanged, into
`packages/sdk-components-organizeos/src/__fixtures__/` and tests the blocks
against them. Change both copies in the same change, and remember that a
published site keeps calling the endpoint it was built against: a change here is
additive, or it ships under a new endpoint version.

- `signups/request-*.json`: bodies of `POST /api/public/site/v1/signups`. A
  checkbox field is sent as the string `"true"` when checked and `""` when not,
  as the Website Lite form sends it. `request-share-code.json` is
  `request-form.json` plus the visit's share code, `referral_code`, which a
  block sends only when the page's `?r=` has a code's shape.
- `signups/request-start.json` and `request-finish.json`: a two-step site form's
  two posts (spec
  `docs/superpowers/specs/2026-12-11-two-step-site-forms-design.md` section 6),
  for the two-step form of `forms.json`. The start sends `step: "start"` and
  only the step-1 keys; the finish sends `step: "finish"`, every key and the
  `continuation` the start answered (43 base64url characters, held by the block
  in memory only).
- `signups/response-*.json`: `{ "status", "body" }` for each outcome and error.
  `response-continue.json` is a start's answer,
  `{ "outcome": "continue", "continuation" }` (200), whatever the address; a
  finish answers as a one-step submission does.
- `member-signups/request-*.json`: bodies of
  `POST /api/public/site/v1/member-signups`, the Join Form's endpoint (spec
  `docs/superpowers/specs/2026-11-04-builder-signup-components-design.md`
  section 6.3; plan `docs/superpowers/plans/2026-11-04-site-member-signups.md`).
  `request-form.json` names the membership form of `forms.json` and sends its
  `name` under `fields`, with the email, a password that meets the platform's
  rules (a test value), the page path and `accept_terms: true`.
  `request-share-code.json` is `request-form.json` plus a share code,
  `referral_code`.
- `member-signups/request-start.json` and `request-finish.json`: a two-step
  membership site form's two posts (spec
  `docs/superpowers/specs/2026-12-11-two-step-site-forms-design.md` section 6;
  plan `docs/superpowers/plans/2026-12-16-two-step-forms-platform-b.md`, P2),
  for the two-step membership form of `forms.json`. The start sends
  `step: "start"`, the email, only the step-1 keys and `accept_terms: true`,
  never a password; the finish sends `step: "finish"`, today's whole body (every
  key of both steps and the password) and the `continuation` the start answered.
- `member-signups/response-*.json`: `{ "status", "body" }` for each outcome and
  error: `check_email` (200, the one answer whatever the address's state),
  `continue` (200, a start's answer with its continuation, whatever the address;
  the same bytes as `signups/response-continue.json`), `invite_only` (403),
  `invalid_password` (422), `invalid_field` (422, naming `name` here),
  `invalid_request` (400), `not_found` (404), `rate_limited` (429) and
  `unavailable` (503). The four generic errors are the same bytes as their
  `signups/` siblings.
- `rsvps/request-*.json`: bodies of `POST /api/public/site/v1/rsvps`, for the
  events of `events.json`. `request-minimal.json` is an event with no shifts,
  questions or guests; `request-full.json` is the event that has them all: a
  guest, a shift with a role, one answer of each question type (a multiselect as
  a JSON array of strings, a checkbox as `"true"`, anything else as typed) and
  `email_consent: true`. `request-share-code.json` is `request-minimal.json`
  plus a share code, `referral_code`.
- `rsvps/response-*.json`: `{ "status", "body" }` for each outcome and error:
  `registered` and `waitlisted` (200), `full`, `ended` and `role_full` (409, the
  latter with its open roles, which may be an empty list), `invalid_field` (422,
  with the field, here an answer's `answers.<question id>`), `invalid_request`
  (400), `not_found` (404), `rate_limited` (429) and `unavailable` (503). A
  `role_full` answer never lists the role the request chose, so
  `response-role-full.json` answers `request-full.json`'s Canvasser with its
  sibling Driver. For a visitor with no guests a block marks Canvasser full and
  enables Driver; `request-full.json` brings a guest, so for it the block marks
  no role full, enables Driver and shows the party message. `events.json` lists
  Driver as `full` because the listing is a snapshot, and a `role_full` answer
  reflects the moment of the post. `response-full.json` stands for an event with
  no room and no waitlist, or a selected shift with no room.
- `share-code.json`: the share code a Website's blocks carry (plan
  `docs/superpowers/plans/2026-10-26-builder-share-code.md`, P5): the query
  parameter and the code's pattern (`client/lib/referrals/code.ts`), valid and
  invalid codes, the platform path patterns a block carries the code to (the
  transactional flow family of
  `client/lib/verification/public-route-allowlist.ts`, in its order), the
  platform paths a block carries the code to (`paths.platform`) and the paths it
  never carries it to (`paths.notCarried`: the site's own pages, the donor
  self-service pages, which carry a token from email, and the site endpoints),
  and carry cases (`withReferralCode`, `client/lib/referrals/carry-code.ts`).
  Both repositories test their own constants against it: OrganizeOS in
  `client/tests/lib/public/site/site-components-contract.test.ts`, the fork in
  its package's share-code tests. It is a Prettier fixed point under both
  repositories' JSON settings (print width 80), so neither pre-commit hook
  changes a byte of either copy.
- `rich-text.json`: the rich-text node format, version 1, that
  `/v1/collections*` sends as `nodes` beside a rich-text value's `html` and
  `text` (design
  `docs/superpowers/specs/2026-10-26-cms-in-the-builder-design.md` section 4.7).
  Each case is sanitised HTML and the tree `toRichTextNodes` builds from it:
  every block, inline and mark, a figure with a caption, and each dropped case
  (protocol-relative and `javascript:` links, `data:` and `http:` images, depth
  past 8). The `generated` cases describe inputs too large to write out (a count
  past 5,000 nodes) as `{ repeat, times }`, with the expected size, head and
  tail. The platform's converter and the fork's `RichText` component both test
  against it.
- `preview-assertion.json`: a test vector for the `X-OOS-Preview` header,
  version 1, that the builder mints for a canvas fetch of `/v1/collections*` and
  the platform verifies (design
  `docs/superpowers/specs/2026-10-26-cms-in-the-builder-design.md` section 4.5):
  a fixed test secret, a payload (`org`, `sub`, `sid`, `iat`, `exp`, Unix
  seconds, in that key order), the base64url payload segment, the base64url
  HMAC-SHA256 of that segment's bytes, and the whole header. The fork's minting
  test and the platform's `verifyPreviewAssertion` test both build to it. The
  secret is a test value and never a deployed one.
- `forms.json`: the body of `GET /v1/forms`.
- `events.json`: the body of `GET /v1/events`, as the route lists it: soonest
  first, with the event's own time zone, and the ended event the
  `?upcoming=true` read leaves out. Every nullable key but `slug`, whose null
  would change `url` to the id fallback, is null in at least one event, so a
  copy's schema is held to it. (`slug` and `end_time` are both NOT NULL in the
  events table; the fixture keeps one null `end_time` anyway, to hold the DTO's
  defensive `.nullable()` and the `?upcoming=true` no-end-time branch.) Each
  event carries its registration details: `waitlist`, `full`, `max_guests`,
  `shifts` (each with its `roles`) and `questions`. One event has a waitlist,
  guests allowed, a full shift, a shift with two roles of which one is full, and
  one question of each type; another is full with no waitlist; the rest have no
  shifts or questions. A shift, a role and a question each hold a null in the
  nullable keys (`description`, `help_text`), and no shift or role count, leader
  or skills appears anywhere (a shift and a role say only whether they are
  `full`).
- `products.json`: the body of `GET /v1/products` (plan
  `docs/superpowers/plans/2026-11-06-builder-shop-blocks.md`, D3 and D6): four
  products on one host, newest first, as the route lists them. A T-shirt whose
  active variants differ in price (`price_varies: true`), a mug with one price
  and no image, a tote bag at odd cents (1999) and a sticker at 0, whose slug
  `sticker-2` is the shape a second product of the same name gets. The one
  nullable key, `image_url`, is null at least once, so a copy's schema is held
  to it. Prices are integer cents, `currency` is always `USD`, and `url` is the
  product's page, `{host}/shop/{slug}`.
- `fundraisers.json`: the body of `GET /v1/fundraisers` (builder donations spec
  `docs/superpowers/specs/2026-11-13-builder-donations-design.md`, 6.1 and 6.2):
  the org's public campaigns, newest first, keyed by the campaign's id. A live
  campaign with a goal and dates, an ended one with no goal, and a third marked
  `"draft": true`, which the route lists only under a verified builder preview.
  Amounts are integer cents and `currency` is always `USD`. The builder fork
  copies it with its Giving blocks (F1).
- `give-embed-fonts.json`: the font families the give embed accepts from a
  site's theme (builder donations spec 2026-11-13, 5.5): the families the fork's
  site templates ship, at the commit `source` names. The platform self-hosts
  each (`client/lib/donations/give-embed/give-embed-fonts.ts`), and any other
  family falls back to the system stack. The fork copies it in F1 and tests its
  template catalog against it, so a new template family is added here first.
- `give-embed-messages.json`: the give embed's frozen contract (builder
  donations spec 2026-11-13, 5.1, 5.6 and W8): its address, the query names the
  Donation form block may send, the fragment key of the site's theme, and the
  two messages the frame posts to the block, to the validated parent origin
  only. They change only additively, since a published block keeps building this
  address. The fork copies this file and `give-embed-fonts.json` in F1.
