// The prop type upstream's HTML importer gives each allowlisted attribute,
// recorded by organizeos-agent-importer.server.test.ts from what
// generateFragmentFromHtml emits for `html`. The rules module
// (organizeos-agent-rules.server.ts) holds the same table as
// AGENT_ATTRIBUTE_TYPES, and its test checks the two agree. `aria-*` is not
// here: the importer types each aria name by its own spec entry
// (aria-hidden is boolean, aria-label a string), so the filters accept a
// string, a number or a boolean for it.

export const attributeTypesHtml = [
  `<div id="i" class="c" title="t" lang="en" dir="ltr" role="note" hidden tabindex="0">x</div>`,
  `<a href="https://example.org" target="_blank" rel="noopener">x</a>`,
  `<img src="asset:abc" alt="d" width="10" height="20" loading="lazy">`,
  `<table><tbody><tr><td colspan="2" rowspan="3" scope="row">x</td><th colspan="2" rowspan="3" scope="col">y</th></tr></tbody></table>`,
  `<ol start="3" reversed type="a"><li value="4">x</li></ol>`,
  `<details open><summary>s</summary></details>`,
].join("");

/** `holder:name`, `*` for every insertable element. */
export const recordedAttributeTypes: ReadonlyArray<
  readonly [string, "string" | "number" | "boolean"]
> = [
  ["*:id", "string"],
  ["*:class", "string"],
  ["*:title", "string"],
  ["*:lang", "string"],
  ["*:dir", "string"],
  ["*:role", "string"],
  ["*:hidden", "boolean"],
  ["*:tabindex", "number"],
  ["a:href", "string"],
  ["a:target", "string"],
  ["a:rel", "string"],
  ["Image:src", "string"],
  ["Image:alt", "string"],
  ["Image:width", "number"],
  ["Image:height", "number"],
  ["Image:loading", "string"],
  ["td:colspan", "number"],
  ["td:rowspan", "number"],
  ["td:scope", "string"],
  ["th:colspan", "number"],
  ["th:rowspan", "number"],
  ["th:scope", "string"],
  ["ol:start", "number"],
  ["ol:reversed", "boolean"],
  ["ol:type", "string"],
  ["li:value", "number"],
  ["details:open", "boolean"],
];
