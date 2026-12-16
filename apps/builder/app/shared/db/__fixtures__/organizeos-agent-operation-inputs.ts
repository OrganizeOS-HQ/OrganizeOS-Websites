// One representative input per mutation operation of upstream's runtime,
// written against the ids of organizeos-agent-build.json. The outcome table
// (organizeos-agent-operations.server.test.ts) runs each on the fixture and
// records what the payload filter makes of its payload. An input that the
// runtime refuses records that refusal: the table pins outcomes for these
// inputs only (spec 13.8).

const emptyFragment = {
  children: [],
  instances: [],
  assets: [],
  dataSources: [],
  resources: [],
  props: [],
  breakpoints: [],
  styleSourceSelections: [],
  styleSources: [],
  styles: [],
};

/** What prepareAgentFragment makes of a small section with a class rule. */
export const agentSectionFragment = {
  children: [{ type: "id", value: "0" }],
  instances: [
    {
      type: "instance",
      id: "0",
      component: "ws:element",
      tag: "section",
      children: [
        { type: "id", value: "1" },
        { type: "id", value: "2" },
      ],
    },
    {
      type: "instance",
      id: "1",
      component: "ws:element",
      tag: "h2",
      children: [{ type: "text", value: "Join us" }],
    },
    {
      type: "instance",
      id: "2",
      component: "ws:element",
      tag: "a",
      children: [{ type: "text", value: "Get involved" }],
    },
  ],
  assets: [],
  dataSources: [],
  resources: [],
  props: [
    {
      id: "2:href",
      instanceId: "2",
      name: "href",
      type: "string",
      value: "/get-involved",
    },
  ],
  breakpoints: [
    { id: "base", label: "" },
    { id: "0", label: "≤ 767px", maxWidth: 767 },
  ],
  styleSourceSelections: [{ instanceId: "0", values: ["3"] }],
  styleSources: [{ type: "token", id: "3", name: "join" }],
  styles: [
    {
      styleSourceId: "3",
      breakpointId: "base",
      property: "paddingTop",
      value: { type: "unit", unit: "px", value: 32 },
    },
    {
      styleSourceId: "3",
      breakpointId: "0",
      property: "paddingTop",
      value: { type: "unit", unit: "px", value: 16 },
    },
  ],
};

const resource = {
  name: "posts",
  method: "get",
  url: JSON.stringify("https://example.org/posts"),
  headers: [],
};

export const operationInputs: Record<string, unknown> = {
  "contentBlocks.connectSource": {
    blockInstanceId: "section",
    renderScope: "page",
    source: { type: "expression", value: JSON.stringify("# Title") },
  },
  "contentBlocks.switchSource": {
    blockInstanceId: "section",
    renderScope: "page",
    source: { type: "expression", value: JSON.stringify("# Title") },
  },
  "contentBlocks.disconnectSource": {
    blockInstanceId: "section",
    renderScope: "page",
  },
  "contentBlocks.editSource": {
    blockInstanceId: "section",
    renderScope: "page",
    source: "# Title",
  },
  "contentBlocks.updateFrontmatter": {
    blockInstanceId: "section",
    renderScope: "page",
    properties: {},
  },
  "contentBlocks.migrateTemplateReferences": {
    assetIds: ["img1"],
    migration: { type: "remove", name: "x" },
  },
  "pages.create": {
    name: "Team",
    path: "/team",
    title: JSON.stringify("Team"),
    meta: { description: JSON.stringify("Our team") },
  },
  "pages.update": {
    pageId: "about",
    values: {
      name: "About us",
      path: "/about-us",
      title: JSON.stringify("About us"),
      meta: { description: JSON.stringify("Who we are") },
    },
  },
  "pages.updateSettings": { pageId: "about", values: { name: "About us" } },
  "pages.updateMarketplace": {
    pageId: "about",
    marketplace: { include: true },
  },
  "pages.savePathInHistory": { pageId: "about", path: "/old-about" },
  "pages.setHome": { pageId: "about" },
  "projectSettings.update": { meta: { siteName: "Renamed" } },
  "responseHeaders.set": { name: "x-test", value: "1" },
  "responseHeaders.delete": { name: "x-test" },
  "projectSettings.updateMarketplaceProduct": {
    category: "sectionTemplates",
    name: "Product",
    thumbnailAssetId: "img1",
    author: "Author",
    email: "author@example.org",
    description: "A product for the marketplace",
  },
  "redirects.create": { old: "/old", new: "/about" },
  "redirects.update": { old: "/old", values: { new: "/" } },
  "redirects.delete": { old: "/old" },
  "redirects.setAll": { redirects: [{ old: "/old", new: "/about" }] },
  "breakpoints.create": { label: "Wide", minWidth: 1440 },
  "breakpoints.update": { breakpointId: "bp479", values: { label: "Small" } },
  "breakpoints.delete": { breakpointId: "bp479" },
  "pages.delete": { pageId: "about" },
  "pages.duplicate": { pageId: "about", projectId: "fixture-project" },
  "pages.copy": { sourceData: {}, pageId: "about" },
  "pageTemplates.create": { name: "Template" },
  "pageTemplates.update": { templateId: "template", values: { name: "x" } },
  "pageTemplates.delete": { templateId: "template" },
  "pageTemplates.duplicate": { templateId: "template" },
  "pageTemplates.reorder": {
    sourceTemplateId: "template",
    targetTemplateId: "template2",
    position: "before",
  },
  "pageTemplates.createPage": {
    projectId: "fixture-project",
    templateId: "template",
    name: "From template",
    path: "/from-template",
  },
  "folders.create": { name: "Blog", slug: "blog" },
  "folders.update": { folderId: "root", values: { name: "Pages" } },
  "folders.delete": { folderId: "news" },
  "folders.duplicate": { folderId: "news", projectId: "fixture-project" },
  "pageTransfer.insert": {
    targetFolderId: "root",
    item: {
      type: "page",
      rootFragment: emptyFragment,
      bodyFragment: emptyFragment,
    },
  },
  "pageTree.move": { childId: "about", parentFolderId: "root", position: 0 },
  "pageTree.reparentOrphans": {},
  "runtimeUi.integrate": {
    parentInstanceId: "section",
    structure: { type: "fragment", fragment: agentSectionFragment },
  },
  "instances.insertComponent": {
    parentInstanceId: "section",
    component: "ws:element",
    tag: "div",
  },
  "instances.insertMdxText": {
    parentInstanceId: "section",
    source: "Hello **world**",
  },
  "instances.insertCollection": {
    parentInstanceId: "section",
    data: { type: "json", value: ["a", "b"] },
    itemFragment: {
      ...emptyFragment,
      children: [{ type: "id", value: "item" }],
      instances: [
        {
          type: "instance",
          id: "item",
          component: "ws:element",
          tag: "div",
          children: [{ type: "text", value: "Item" }],
        },
      ],
    },
  },
  "instances.insertFragment": {
    parentInstanceId: "section",
    fragment: agentSectionFragment,
    mode: "append",
  },
  "slots.attach": { sourceSlotId: "slot", parentInstanceId: "section" },
  "slots.extract": { instanceSelector: ["heading", "section", "homeBody"] },
  "instances.move": {
    moves: [{ instanceId: "heading", parentInstanceId: "homeBody" }],
  },
  "instances.reparent": {
    sourceInstanceSelector: ["heading", "section", "homeBody"],
    dropTarget: {
      parentSelector: ["para", "section", "homeBody"],
      position: "end",
    },
  },
  "instances.fillGrid": {
    parentInstanceId: "section",
    totalCells: 4,
    breakpointId: "base",
  },
  "instances.wrap": {
    instanceSelector: ["heading", "section", "homeBody"],
    component: "ws:element",
    tag: "div",
  },
  "instances.convert": {
    instanceSelector: ["heading", "section", "homeBody"],
    component: "ws:element",
    tag: "h3",
  },
  "instances.unwrap": {
    instanceSelector: ["strong", "para", "section", "homeBody"],
  },
  "instances.clone": {
    sourceInstanceId: "heading",
    targetParentInstanceId: "homeBody",
  },
  "instances.duplicateAfterItself": {
    sourceInstanceId: "heading",
    parentInstanceId: "section",
  },
  "instances.delete": { instanceIds: ["para"] },
  "instances.deleteBySelector": {
    instanceSelector: ["heading", "section", "homeBody"],
  },
  "instances.updateProps": {
    updates: [
      { instanceId: "heading", name: "title", type: "string", value: "Hello" },
    ],
  },
  "instances.replacePropText": { find: "example.org", replace: "example.com" },
  "instances.deleteProps": {
    deletions: [{ instanceId: "link", name: "href" }],
  },
  "instances.bindProps": {
    bindings: [
      {
        instanceId: "heading",
        name: "title",
        binding: { type: "expression", value: "greeting" },
      },
    ],
  },
  "instances.updateText": { instanceId: "heading", childIndex: 0, text: "Hi" },
  "instances.replaceText": { find: "Welcome", replace: "Hello" },
  "instances.setTextContent": {
    operation: "set",
    instanceId: "heading",
    text: "Hello there",
    mode: "text",
  },
  "instances.updateTextTree": {
    rootInstanceId: "heading",
    instances: [
      {
        type: "instance",
        id: "heading",
        component: "ws:element",
        tag: "h2",
        children: [{ type: "text", value: "Hi" }],
      },
    ],
  },
  "instances.setTag": { instanceId: "heading", tag: "h3" },
  "instances.setLabel": { instanceId: "heading", label: "Title" },
  "instances.setName": { instanceId: "heading", name: "title" },
  "styles.updateDeclarations": {
    updates: [
      {
        instanceId: "heading",
        property: "color",
        value: { type: "keyword", value: "red" },
        createLocalIfMissing: true,
      },
    ],
  },
  "styles.deleteDeclarations": {
    deletions: [{ instanceId: "section", property: "paddingTop" }],
  },
  "styles.updateSelectedDeclarations": {
    updates: [
      {
        instanceId: "section",
        property: "color",
        value: { type: "keyword", value: "red" },
        styleSourceId: "sectionLocal",
      },
    ],
  },
  "styles.deleteSelectedDeclarations": {
    deletions: [
      {
        instanceId: "section",
        property: "paddingTop",
        styleSourceId: "sectionLocal",
      },
    ],
  },
  "styles.replaceValues": {
    property: "paddingTop",
    fromValue: { type: "unit", unit: "px", value: 32 },
    toValue: { type: "unit", unit: "px", value: 40 },
  },
  "designTokens.create": {
    tokens: [
      { name: "accent", styles: { color: { type: "keyword", value: "red" } } },
    ],
  },
  "designTokens.import": {
    source: {
      format: "dtcg",
      document: { color: { primary: { $type: "color", $value: "#ff0000" } } },
    },
  },
  "designTokens.createAttached": {
    tokens: [
      { name: "accent", styles: { color: { type: "keyword", value: "red" } } },
    ],
    instanceIds: ["heading"],
  },
  "designTokens.updateStyles": {
    designTokenId: "brandToken",
    updates: [{ property: "color", value: "red" }],
  },
  "designTokens.deleteStyles": {
    designTokenId: "brandToken",
    deletions: [{ property: "color" }],
  },
  "designTokens.attach": {
    designTokenId: "brandToken",
    instanceIds: ["heading"],
  },
  "designTokens.detach": {
    designTokenId: "brandToken",
    instanceIds: ["section"],
  },
  "designTokens.extract": { instanceIds: ["section"], name: "sectionToken" },
  "styleSources.rename": { styleSourceId: "brandToken", name: "brand2" },
  "styleSources.delete": { styleSourceIds: ["brandToken"] },
  "styleSources.setLock": { styleSourceId: "brandToken", locked: true },
  "styleSources.reorder": {
    instanceId: "section",
    styleSourceIds: ["sectionLocal", "brandToken"],
  },
  "styleSources.clearStyles": { styleSourceId: "sectionLocal" },
  "styleSources.duplicate": {
    instanceId: "section",
    styleSourceId: "brandToken",
  },
  "styleSources.convertLocalToToken": {
    instanceId: "section",
    styleSourceId: "sectionLocal",
    name: "sectionStyle",
  },
  "cssVariables.define": {
    vars: { "--accent-color": { type: "keyword", value: "green" } },
  },
  "cssVariables.delete": { names: ["--accent-color"], force: true },
  "cssVariables.rewriteRefs": { map: { "--accent-color": "--main-color" } },
  "cssVariables.rename": { oldName: "--accent-color", newName: "--main-color" },
  "variables.create": {
    scopeInstanceId: "section",
    name: "count",
    value: { type: "number", value: 1 },
  },
  "variables.update": {
    dataSourceId: "pageVar",
    values: { name: "greeting2" },
  },
  "variables.delete": { dataSourceId: "scopedVar" },
  "variables.deleteUnused": {},
  "assetsResources.create": { name: "files", scopeInstanceId: "section" },
  "assetsResources.update": {
    resourceId: "formResource",
    values: { name: "files" },
  },
  "resources.create": { resource, scopeInstanceId: "section" },
  "resources.update": { resourceId: "formResource", values: { name: "form2" } },
  "resources.replaceText": {
    find: "form",
    replace: "contact",
    fields: ["name"],
  },
  "resources.upsert": { resource, scopeInstanceId: "section" },
  "resources.upsertProp": {
    instanceId: "resourceForm",
    propName: "action",
    resource: { ...resource, method: "post" },
  },
  "resources.delete": { resourceId: "formResource", force: true },
  "assetFolders.create": { name: "Uploads" },
  "assetFolders.update": { folderId: "folder", values: { name: "x" } },
  "assetFolders.delete": { folderId: "folder" },
  "assetFolders.duplicate": { folderId: "folder" },
  "assets.update": { assetId: "img1", values: { description: "New" } },
  "assets.setImageDescriptions": {
    updates: [{ assetId: "img1", description: "New" }],
  },
  "assets.add": {
    asset: {
      id: "img2",
      size: 1,
      name: "b_abc.png",
      createdAt: "2026-11-30T00:00:00.000Z",
      format: "png",
      meta: { width: 1, height: 1 },
      type: "image",
    },
  },
  "assets.duplicate": { assetId: "img1" },
  "assets.replace": { fromAssetId: "img1", toAssetId: "font1" },
  "assets.delete": { assetIds: ["font1"] },
};

/**
 * The tool each mapped mutation runs under, and its set_text target, so the
 * outcome table also records each under its own tool (plan amendment B9),
 * with its set_text or set_styles target.
 */
export const mappedOperationTools: Record<
  string,
  {
    tool: string;
    textTargetId?: string;
    styleTargetId?: string;
    duplicateSourceId?: string;
    /** website_attach_token's option, matching the operation's input. */
    attach?: {
      tokenId: string;
      targetIds: ReadonlySet<string>;
      detach: boolean;
      detachable?: ReadonlyMap<string, "any" | ReadonlySet<string>>;
    };
  }
> = {
  "pages.create": { tool: "website_create_page" },
  "pages.update": { tool: "website_update_page" },
  "instances.insertFragment": { tool: "website_insert_html" },
  "instances.setTextContent": {
    tool: "website_set_text",
    textTargetId: "heading",
  },
  "instances.updateProps": { tool: "website_set_attributes" },
  "instances.deleteProps": { tool: "website_set_attributes" },
  "styles.updateDeclarations": {
    tool: "website_set_styles",
    styleTargetId: "heading",
  },
  "styles.deleteDeclarations": {
    tool: "website_set_styles",
    styleTargetId: "section",
  },
  "instances.move": { tool: "website_move_element" },
  "instances.duplicateAfterItself": {
    tool: "website_duplicate_element",
    duplicateSourceId: "heading",
  },
  "instances.delete": { tool: "website_delete_element" },
  // token reuse plan, A1-7: the detach runs on an element the test treats
  // as qualifying (D3), as the write path would pass it
  "designTokens.attach": {
    tool: "website_attach_token",
    attach: {
      tokenId: "brandToken",
      targetIds: new Set(["heading"]),
      detach: false,
    },
  },
  "designTokens.detach": {
    tool: "website_attach_token",
    attach: {
      tokenId: "brandToken",
      targetIds: new Set(["section"]),
      detach: true,
      detachable: new Map([["section", "any"]]),
    },
  },
};
