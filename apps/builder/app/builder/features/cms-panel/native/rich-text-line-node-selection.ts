// Node selections in a lined container, their handlers, and the line code's root input listeners.
import { $isHorizontalRuleNode } from "@lexical/react/LexicalHorizontalRuleNode";
import { $isQuoteNode } from "@lexical/rich-text";
import {
  $addUpdateTag,
  $createNodeSelection,
  $createRangeSelection,
  $getEditor,
  $getNearestNodeFromDOMNode,
  $getNodeByKey,
  $getSelection,
  $isElementNode,
  $isNodeSelection,
  $isRangeSelection,
  $isTextNode,
  $setSelection,
  CONTROLLED_TEXT_INSERTION_COMMAND,
  DELETE_CHARACTER_COMMAND,
  DELETE_LINE_COMMAND,
  DELETE_WORD_COMMAND,
  KEY_BACKSPACE_COMMAND,
  KEY_DELETE_COMMAND,
  type LexicalCommand,
  type LexicalEditor,
  type LexicalNode,
  type NodeKey,
  type NodeSelection,
  PASTE_COMMAND,
  type RangeSelection,
} from "lexical";
import { objectKlassEquals } from "@lexical/utils";
import {
  $isCmsLineNode,
  isBlockDecorator,
  isLinedContainer,
} from "./rich-text-line-node";
import { $unwrapLines } from "./rich-text-line-normalise";
import { rememberCompositionStart } from "./rich-text-line-history";
import {
  $isCaretWithNoTextPlace,
  $notePasteHeldLine,
  $paragraphAtCaretWithNoTextPlace,
  $pointBesideNodeIntoText,
  $pointIntoAdjacentBlock,
  $resolveLinedPoints,
} from "./rich-text-line-points";
import {
  $hasMark,
  $mark,
  HEAD_PATH_TAG,
  PASTE_OVER_NODE_MARK,
} from "./rich-text-line-removal";

/**
 * Where a typed letter goes beside a block node-selected in a lined
 * container: the element point directly after the block (D15), which
 * `$resolveLinedPoints` takes into a line. Null for a block that is not
 * attached or does not stand in a lined container.
 */
export const $caretAfterLinedBlock = (node: LexicalNode | null | undefined) => {
  if (node == null || node.isAttached() === false) {
    return null;
  }
  const container = node.getParent();
  if (isLinedContainer(container) === false) {
    return null;
  }
  const index = node.getIndexWithinParent() + 1;
  const range = $createRangeSelection();
  range.anchor.set(container.getKey(), index, "element");
  range.focus.set(container.getKey(), index, "element");
  return range;
};

/**
 * The node a node selection's toolbar commands act after: the last
 * selected node in document order (U2, T37.1's point).
 */
const $lastSelectedNode = (selection: NodeSelection) =>
  selection
    .getNodes()
    .filter((node) => node.isAttached())
    .reduce<LexicalNode | undefined>(
      (last, node) => (last === undefined || last.isBefore(node) ? node : last),
      undefined
    );

/**
 * The point directly after `node`, unresolved, as a collapsed range that is
 * not set: for an inline image the text point directly after it in its
 * text (the start of what follows it, else the end of its parent), for a
 * rule or a figure the element point after it. Reads only.
 */
const $pointAfterNode = (node: LexicalNode): RangeSelection => {
  const range = $createRangeSelection();
  const place = (key: NodeKey, offset: number, type: "text" | "element") => {
    range.anchor.set(key, offset, type);
    range.focus.set(key, offset, type);
  };
  const parent = node.getParentOrThrow();
  const index = node.getIndexWithinParent() + 1;
  const next = node.getNextSibling();
  if (isBlockDecorator(node) === false) {
    const first = $isElementNode(next) ? next.getFirstDescendant() : next;
    if ($isTextNode(first)) {
      place(first.getKey(), 0, "text");
      return range;
    }
  }
  place(parent.getKey(), index, "element");
  return range;
};

/** The node selection's twin caret where the toolbar reads its state. */
export const $twinCaretNodeToRead = (): LexicalNode | null => {
  const selection = $getSelection();
  if ($isNodeSelection(selection) === false) {
    return null;
  }
  const node = $lastSelectedNode(selection);
  if (node === undefined) {
    return null;
  }
  const range = $pointAfterNode(node);
  const point = range.anchor;
  if (
    isBlockDecorator(node) &&
    $pointBesideNodeIntoText(point) === false &&
    $pointIntoAdjacentBlock(point) === false &&
    // a lined container takes the caret in a line of its own
    isLinedContainer(point.getNode()) === false
  ) {
    return null;
  }
  return point.getNode();
};

/**
 * T3, F5 (D15's third bullet; U1, U2): a toolbar command at a node selection
 * acts at its twin caret, a collapsed caret directly after the node (the
 * last selected node in document order), set here as the selection in the
 * command's own update before anything else it does:
 *
 * 1. an inline image: the text point directly after it, whichever arrow
 *    selected it;
 * 2. a rule or figure in a lined container: D18's resolution of the
 *    element point after it;
 * 3. a rule or figure on the root or in a quote, with a block after it that
 *    has a text place: the start of that block's first text place (the
 *    edge-caret mover);
 * 4. nothing after it, or another rule or figure (U1): with `atNoTextPlace`
 *    "caret" the caret stays on the element point after the node, where the
 *    command's own U1 rule acts (a new paragraph there); with "keep" the
 *    node selection is left as it was and nothing is written.
 *
 * "caret" when the selection is now that caret ("caret in a new line" where
 * D18 made an empty line for it); "no text place" for case 4 with "keep";
 * "none" without a node selection (the command acts on the selection it
 * has).
 */
export const $selectTwinCaret = (
  atNoTextPlace: "caret" | "keep"
): "caret" | "caret in a new line" | "no text place" | "none" => {
  const selection = $getSelection();
  if ($isNodeSelection(selection) === false) {
    return "none";
  }
  const node = $lastSelectedNode(selection);
  if (node === undefined) {
    return "none";
  }
  $setSelection($pointAfterNode(node));
  if (isBlockDecorator(node) === false) {
    return "caret";
  }
  if ($resolveLinedPoints(true)) {
    return "caret in a new line";
  }
  if (atNoTextPlace === "keep" && $isCaretWithNoTextPlace()) {
    $setSelection(selection);
    return "no text place";
  }
  return "caret";
};

/**
 * The selected nodes of a node selection a command took when it started
 * (Link's popover, Image's file chooser), selected again where they are
 * still attached. False when none is.
 */
export const $selectNodesAgain = (keys: NodeKey[]): boolean => {
  const attached = keys.filter(
    (key) => $getNodeByKey(key)?.isAttached() === true
  );
  if (attached.length === 0) {
    return false;
  }
  const nodes = $createNodeSelection();
  for (const key of attached) {
    nodes.add(key);
  }
  $setSelection(nodes);
  return true;
};

/** The keys of the current node selection, or null for any other. */
export const $nodeSelectionKeys = (): NodeKey[] | null => {
  const selection = $getSelection();
  return $isNodeSelection(selection)
    ? selection.getNodes().map((node) => node.getKey())
    : null;
};

/**
 * U3 (T12): a press on a node-selected rule leaves the rule selected, so
 * no press on a rule leaves the field with no selection. Without Shift the
 * pressed rule is then the one node selected; with Shift a rule that is the
 * only node selected stays, and one of several leaves the selection as a
 * Shift+press does. True when the press is decided here.
 */
export const $pressOnSelectedRule = (event: MouseEvent): boolean => {
  const selection = $getSelection();
  const target = event.target;
  if (
    $isNodeSelection(selection) === false ||
    target instanceof Node === false
  ) {
    return false;
  }
  const rule = $getNearestNodeFromDOMNode(target);
  if (
    rule === null ||
    isBlockDecorator(rule) === false ||
    rule.getType() !== "horizontalrule" ||
    $getEditor().getElementByKey(rule.getKey()) !== target ||
    selection.has(rule.getKey()) === false
  ) {
    return false;
  }
  const count = selection.getNodes().length;
  if (event.shiftKey && count > 1) {
    return false;
  }
  if (count > 1) {
    const only = $createNodeSelection();
    only.add(rule.getKey());
    $setSelection(only);
  }
  return true;
};

/**
 * A node selection of a block in a lined container becomes a caret in a
 * line after the block; with `replace`, the block goes (a paste, a drop or
 * typing replaces it).
 */
export const $nodeSelectionIntoLine = (replace: boolean, create: boolean) => {
  const selection = $getSelection();
  if ($isNodeSelection(selection) === false) {
    return;
  }
  const nodes = selection.getNodes();
  const range = $caretAfterLinedBlock(nodes.at(-1));
  if (range === null) {
    return;
  }
  $setSelection(range);
  $resolveLinedPoints(create);
  if (replace) {
    for (const node of nodes) {
      node.remove();
    }
  }
};

/**
 * A node selection in a lined container, for a command the head runs
 * well there (a paste of HTML or of the field's own nodes, a cut, a
 * delete): the container's lines give way to their children for this
 * update, so the head's own path runs over the head's tree, and the line
 * rules wrap the result at the end of the update. True when it did.
 */
export const $headPathOverNodeSelection = () => {
  const selection = $getSelection();
  if ($isNodeSelection(selection) === false) {
    return false;
  }
  const parent = selection.getNodes().at(-1)?.getParent() ?? null;
  const container = $isCmsLineNode(parent) ? parent.getParent() : parent;
  if (isLinedContainer(container) === false) {
    return false;
  }
  $unwrapLines(container.getChildren());
  $mark(HEAD_PATH_TAG);
  return true;
};

/**
 * K8, D15: whether the selection is rules node-selected outside a lined
 * container, where typed and composed text land at the twin caret.
 */
const $rulesSelectedInOrdinaryContent = () => {
  const selection = $getSelection();
  if ($isNodeSelection(selection) === false) {
    return false;
  }
  const nodes = selection.getNodes();
  return (
    nodes.length > 0 &&
    nodes.every(
      (node) =>
        $isHorizontalRuleNode(node) &&
        isLinedContainer(node.getParent()) === false
    )
  );
};

/**
 * K8, D15, U1, U2: with rules node-selected outside a lined container, the
 * twin caret (directly after the last in document order) becomes the
 * selection, and where it has no text place a new paragraph is made there
 * for the text; the rules stay. False when the selection is not such.
 */
const $twinCaretForText = () => {
  if ($rulesSelectedInOrdinaryContent() === false) {
    return false;
  }
  $selectTwinCaret("caret");
  $paragraphAtCaretWithNoTextPlace();
  return true;
};

/** A collapsed caret on an element point with a rule or a figure directly beside it. */
const $caretBesideBlockNode = () => {
  const selection = $getSelection();
  if (
    $isRangeSelection(selection) === false ||
    selection.isCollapsed() === false ||
    selection.anchor.type !== "element"
  ) {
    return false;
  }
  const { offset } = selection.anchor;
  const parent = selection.anchor.getNode();
  return (
    $isElementNode(parent) &&
    (isBlockDecorator(parent.getChildAtIndex(offset)) ||
      (offset > 0 && isBlockDecorator(parent.getChildAtIndex(offset - 1))))
  );
};

/** Typed or composed text lands directly after a selected node, which stays (D15, K8). */
export const $typeIntoLine = (payload: unknown): boolean => {
  if ($hasMark(HEAD_PATH_TAG)) {
    return false;
  }
  // a drop carries a data transfer: it is a paste
  if (typeof payload === "string" && $twinCaretForText() === false) {
    $nodeSelectionIntoLine(false, true);
  }
  // U1 (T81.4): a composition that starts on a point with no text place
  // (where the composition's start moved the caret), and text typed at a
  // collapsed caret with no text place beside a rule or a figure, go in a
  // new paragraph made there, in the text's own update
  if (
    typeof payload === "string" &&
    ($getEditor().isComposing() || $caretBesideBlockNode())
  ) {
    $paragraphAtCaretWithNoTextPlace();
  }
  return false;
};

/**
 * The selected nodes go once a paste at the point after them is done (D15).
 * T37.2: where the paste inserted nothing, the caret stays in the line made
 * at that point, where the nodes were.
 */
const $removeAfterPaste = (nodes: LexicalNode[]) => {
  for (const node of nodes) {
    if (node.isAttached()) {
      node.remove();
    }
  }
  const after = $getSelection();
  const line = $isRangeSelection(after) ? after.anchor.getNode() : null;
  if (
    $isRangeSelection(after) &&
    after.isCollapsed() &&
    $isCmsLineNode(line) &&
    line.isEmpty() &&
    line.isAttached()
  ) {
    $notePasteHeldLine(line);
  }
};

/** Whether a clipboard holds something a paste inserts (D15). */
const insertsSomething = (data: DataTransfer | null) =>
  data !== null &&
  ["text/plain", "text/html", "application/x-lexical-editor"].some(
    (format) => data.getData(format) !== ""
  );

/**
 * D15, U1: a paste that inserts nothing (a clipboard of files only, or with
 * no content) with a figure node-selected that has no block on one side
 * changes nothing: no paragraph is made beside it and no undo step is
 * added. True when it decided the paste.
 */
export const $nodeSelectionPasteOfNothing = (payload: unknown): boolean => {
  const selection = $getSelection();
  if (
    $isNodeSelection(selection) === false ||
    objectKlassEquals(payload, ClipboardEvent) === false
  ) {
    return false;
  }
  const event = payload as ClipboardEvent;
  if (insertsSomething(event.clipboardData)) {
    return false;
  }
  const nodes = selection.getNodes();
  const figure = nodes.length === 1 ? nodes[0] : null;
  if (
    isBlockDecorator(figure) === false ||
    $isHorizontalRuleNode(figure) ||
    ($isElementNode(figure.getPreviousSibling()) &&
      $isElementNode(figure.getNextSibling()))
  ) {
    return false;
  }
  event.preventDefault();
  return true;
};

/**
 * C15, U1, U2 (R2): rules node-selected outside a lined container. The
 * caret goes directly after the last selected rule in document order (the
 * twin caret): the start of the text place that follows it, or, where none
 * follows (nothing, or another rule or a figure), a new paragraph made
 * there, the rules staying (U1). True when the rules go once the paste is
 * in, false when they stay, null (the selection unchanged) for a selection
 * this does not cover.
 */
const $caretAfterSelectedRules = (nodes: LexicalNode[]): boolean | null => {
  const selection = $getSelection();
  if (nodes.length === 0 || nodes.every($isHorizontalRuleNode) === false) {
    return null;
  }
  const last = nodes.reduce((found, node) =>
    found.isBefore(node) ? node : found
  );
  // a lined container's own caret is `$nodeSelectionIntoLine`'s
  const parent: LexicalNode | null = last.getParent();
  if (parent === null || isLinedContainer(parent)) {
    return null;
  }
  const index = last.getIndexWithinParent() + 1;
  const range = $createRangeSelection();
  range.anchor.set(parent.getKey(), index, "element");
  range.focus.set(parent.getKey(), index, "element");
  $setSelection(range);
  if ($paragraphAtCaretWithNoTextPlace()) {
    return false;
  }
  if ($pointBesideNodeIntoText(range.anchor) === false) {
    $setSelection(selection);
    return null;
  }
  range.focus.set(range.anchor.key, range.anchor.offset, range.anchor.type);
  return true;
};

/**
 * T95.3: the field's own paste path runs at the caret now set, every paste
 * rule with it; the selected nodes go after Lexical's insert, in an update
 * queued behind it in the same commit.
 */
const $pasteHereThenRemove = (event: ClipboardEvent, nodes: LexicalNode[]) => {
  const editor = $getEditor();
  event.preventDefault();
  $mark(PASTE_OVER_NODE_MARK);
  editor.dispatchCommand(PASTE_COMMAND, event);
  editor.update(() => $removeAfterPaste(nodes));
};

/** A paste or drop over a node selection (D15, C15). */
export const $nodeSelectionPaste = (
  command: LexicalCommand<unknown>,
  payload: unknown
): boolean => {
  if ($hasMark(HEAD_PATH_TAG)) {
    return false;
  }
  const selection = $getSelection();
  const data =
    command === PASTE_COMMAND && objectKlassEquals(payload, ClipboardEvent)
      ? (payload as ClipboardEvent).clipboardData
      : null;
  const isRich =
    data !== null &&
    (data.getData("text/html") !== "" ||
      data.getData("application/x-lexical-editor") !== "");
  // 14.8 (D15): in a lined container that starts with a block,
  // where the head's own path does not end, Lexical's order for a
  // node selection, with the point after the last selected node
  // resolved by D18 first: the paste runs at that caret, as a paste
  // there does (D14), then the selected nodes go. A container that
  // starts with a line keeps the head's write
  if (isRich && $isNodeSelection(selection)) {
    const nodes = selection.getNodes();
    const container = nodes.at(-1)?.getParent() ?? null;
    if (
      isLinedContainer(container) &&
      $isCmsLineNode(container.getFirstChild()) === false
    ) {
      $nodeSelectionIntoLine(false, true);
      if ($isRangeSelection($getSelection())) {
        $pasteHereThenRemove(payload as ClipboardEvent, nodes);
        return true;
      }
    }
    // U9 (T37.1): rules between, before or after a quote's paragraphs: the
    // paste runs at the caret directly after the last selected rule (a new
    // paragraph there where no text place follows, U1), and the selected
    // rules then go
    const quote = nodes.at(-1)?.getParent() ?? null;
    if (
      $isQuoteNode(quote) &&
      isLinedContainer(quote) === false &&
      $caretAfterSelectedRules(nodes) !== null
    ) {
      $pasteHereThenRemove(payload as ClipboardEvent, nodes);
      return true;
    }
  }
  if (isRich && $headPathOverNodeSelection()) {
    return false;
  }
  // plain text replaces the node; a clipboard of files only leaves it
  if (
    command === PASTE_COMMAND &&
    data !== null &&
    data.getData("text/plain") !== ""
  ) {
    // C15 in every container: outside a lined container the paste runs at
    // the caret directly after the last selected rule, which then goes; with
    // no text place after it, in a new paragraph made there, and the rules
    // stay (U1, U2)
    if (isRich === false && $isNodeSelection(selection)) {
      const nodes = selection.getNodes();
      const replace = $caretAfterSelectedRules(nodes);
      if (replace !== null) {
        if (replace) {
          for (const node of nodes) {
            node.remove();
          }
        }
        return false;
      }
      // U2: in a lined container too, the point after the last selected
      // node in document order, whatever order they were selected in
      if (nodes.length > 1) {
        const ordered = $createNodeSelection();
        for (const node of [...nodes].sort((a, b) =>
          a.isBefore(b) ? -1 : 1
        )) {
          ordered.add(node.getKey());
        }
        $setSelection(ordered);
      }
    }
    $nodeSelectionIntoLine(true, false);
  }
  return false;
};

/**
 * A remove command under a node selection in a lined container takes the
 * head's path (D15); the removal mark then skips the update. Only a
 * command whose node-selection path removes the selected nodes unwraps:
 * Lexical's word and line deletes act on a range only, so under a node
 * selection they change nothing, and an unwrap there would dirty the item
 * for no change (T45.1).
 */
export const $headPathOnRemove = (
  command: LexicalCommand<unknown>
): boolean => {
  if (command === DELETE_WORD_COMMAND || command === DELETE_LINE_COMMAND) {
    return false;
  }
  if ($hasMark(HEAD_PATH_TAG) === false) {
    $headPathOverNodeSelection();
  }
  return false;
};

/**
 * F10, F11: a delete that arrives as `beforeinput` with no keydown of its
 * own (an input method, a virtual keyboard, a keydown read as
 * `Unidentified`), held per editor while that event is dispatched: its
 * direction and the caret it arrived at. `$deleteWithNoKey` reads it once.
 */
type KeylessDelete = {
  event: InputEvent;
  isBackward: boolean;
  caret: { key: NodeKey; offset: number; type: "text" | "element" } | null;
};

const keylessDeletes = new WeakMap<LexicalEditor, KeylessDelete>();

/** The key a keyless delete runs as: Backspace backward, Delete forward. */
const deleteKey = (isBackward: boolean) =>
  new KeyboardEvent("keydown", {
    key: isBackward ? "Backspace" : "Delete",
    cancelable: true,
  });

/**
 * F10, F11: the delete command Lexical dispatches for a keyless delete
 * (DELETE_CHARACTER backward for `deleteContentBackward`, DELETE_LINE
 * forward for `deleteContentForward`) runs as Backspace or Delete does, from
 * the caret the delete arrived at: every rule the field and Lexical have on
 * the key runs (the outdent, the image removal, D9, U8, 16.10, 16.13, the
 * deletes at a resolved caret), and a forward delete removes one character
 * (F10). True when the key's handlers decided the delete.
 */
export const $deleteWithNoKey = (
  command: LexicalCommand<unknown>,
  payload: unknown
): boolean => {
  const editor = $getEditor();
  const arriving = keylessDeletes.get(editor);
  if (arriving === undefined) {
    return false;
  }
  keylessDeletes.delete(editor);
  const { event, isBackward, caret } = arriving;
  if (
    event.eventPhase === Event.NONE ||
    payload !== isBackward ||
    command !== (isBackward ? DELETE_CHARACTER_COMMAND : DELETE_LINE_COMMAND)
  ) {
    return false;
  }
  // Lexical places a collapsed selection on the event's target range
  // first: the key acts at the caret the delete arrived at
  const selection = $getSelection();
  if (
    caret !== null &&
    $isRangeSelection(selection) &&
    $getNodeByKey(caret.key) !== null &&
    (selection.isCollapsed() === false ||
      selection.anchor.key !== caret.key ||
      selection.anchor.offset !== caret.offset ||
      selection.anchor.type !== caret.type)
  ) {
    selection.anchor.set(caret.key, caret.offset, caret.type);
    selection.focus.set(caret.key, caret.offset, caret.type);
  }
  return editor.dispatchCommand(
    isBackward ? KEY_BACKSPACE_COMMAND : KEY_DELETE_COMMAND,
    deleteKey(isBackward)
  );
};

/**
 * The root's input listeners of the line code: its `beforeinput` handler
 * (typed text with a block node-selected in a lined container lands
 * directly after the node, which stays (D15); Lexical leaves text typed
 * over a node selection to the browser, so the field takes the
 * `beforeinput` first; Safari's text replacement; and a delete with no
 * keydown of its own, F10 and F11), and its
 * `compositionstart` handler (the move before a leading link, then
 * `rememberCompositionStart`, Task 20). Each is
 * created once per registration and follows the root: removed from the
 * previous root, added to the new one, and removed at the cleanup.
 */
export const registerLineInputListener = (editor: LexicalEditor) => {
  // a composition at the start of a line that starts with a link lands
  // before the link, as a typed letter does: the caret stands on the
  // line's start before the composition begins
  const onCompositionStart = () => {
    // F12: what the composition's end needs, before Lexical's own
    // compositionstart handler changes anything; the state before is the
    // person's, before the two point moves below
    const before = editor.getEditorState();
    moveToTwinCaret();
    moveBeforeLeadingLink();
    composeForward();
    rememberCompositionStart(editor, before);
  };
  // K8, D15 (T81.4): a composition started with a rule node-selected
  // composes at the twin caret, as a typed letter lands there: the caret is
  // set there before Lexical's own compositionstart handler reads the
  // selection (a point move; an empty line D18 makes for it is merged into
  // the history's current step). Where the twin caret has no text place
  // (U1) the caret stays on the point after the rule and the composition's
  // own first update makes the paragraph there
  const moveToTwinCaret = () => {
    const $rulesSelected = () => {
      const selection = $getSelection();
      return (
        $isNodeSelection(selection) &&
        selection.getNodes().length > 0 &&
        selection.getNodes().every(isBlockDecorator) &&
        selection
          .getNodes()
          .every(
            (node) =>
              $isHorizontalRuleNode(node) || isLinedContainer(node.getParent())
          )
      );
    };
    if (editor.getEditorState().read($rulesSelected) === false) {
      return;
    }
    editor.update(
      () => {
        if ($rulesSelected() === false) {
          return;
        }
        if ($selectTwinCaret("caret") === "caret in a new line") {
          $addUpdateTag("history-merge");
        }
      },
      { discrete: true }
    );
  };
  // 16.20: a composition over a backward range composes as over the
  // forward range: the range's ends are swapped before Lexical's own
  // compositionstart handler runs (a point move only: no tag).
  // T59 defect 6 (16.20, F12): and in the format of the text it starts
  // in, as the forward range placed at that text does. A range the page
  // makes (real keys, a drag) carries the format its texts share: none
  // from plain into bold. Lexical's composition start then writes the
  // start character in that format, and its input handler, finding the
  // composed node's format unlike the selection's
  // (`$shouldPreventDefaultAndInsertText`), ends the composition for the
  // editor at the first composed text while the page composes on: the
  // page's composition starts again, a second undo step. The selection
  // takes its first point's text's format and style (a selection change
  // only: no node is dirty, no tag)
  const composeForward = () => {
    const $backward = () => {
      const selection = $getSelection();
      return (
        $isRangeSelection(selection) &&
        selection.isCollapsed() === false &&
        selection.isBackward()
      );
    };
    // the text at the selection's anchor, when the selection's format or
    // style is not its own. getStartEndPoints() gives [anchor, focus], so
    // the anchor is the range's start only for a forward range: in the
    // update below the backward swap runs first; in the read that gates
    // the update a backward range runs the update whatever this returns
    const $startUnlikeSelection = () => {
      const selection = $getSelection();
      if ($isRangeSelection(selection) === false || selection.isCollapsed()) {
        return null;
      }
      const [start] = selection.getStartEndPoints() ?? [];
      const node = start?.type === "text" ? start.getNode() : null;
      return $isTextNode(node) &&
        (node.getFormat() !== selection.format ||
          node.getStyle() !== selection.style)
        ? node
        : null;
    };
    if (
      editor
        .getEditorState()
        .read(() => $backward() || $startUnlikeSelection() !== null) === false
    ) {
      return;
    }
    editor.update(
      () => {
        const selection = $getSelection();
        if ($isRangeSelection(selection) === false) {
          return;
        }
        if ($backward()) {
          const { anchor, focus } = selection;
          const start = {
            key: focus.key,
            offset: focus.offset,
            type: focus.type,
          };
          focus.set(anchor.key, anchor.offset, anchor.type);
          anchor.set(start.key, start.offset, start.type);
        }
        const node = $startUnlikeSelection();
        if (node !== null) {
          // RangeSelection has no setter for its format in Lexical 0.21
          selection.format = node.getFormat();
          selection.setStyle(node.getStyle());
        }
      },
      { discrete: true }
    );
  };
  const moveBeforeLeadingLink = () => {
    const $atLinkLedLineStart = () => {
      const selection = $getSelection();
      if (
        $isRangeSelection(selection) === false ||
        selection.isCollapsed() === false
      ) {
        return false;
      }
      const point = selection.anchor;
      const text = point.getNode();
      const link = text.getParent();
      const line = link?.getParent() ?? null;
      return (
        point.type === "text" &&
        point.offset === 0 &&
        $isElementNode(link) &&
        link.isInline() &&
        link.getFirstChild()?.is(text) === true &&
        $isCmsLineNode(line) &&
        line.getFirstChild()?.is(link) === true
      );
    };
    if (editor.getEditorState().read($atLinkLedLineStart) === false) {
      return;
    }
    editor.update(
      () => {
        const selection = $getSelection();
        if (
          $isRangeSelection(selection) === false ||
          selection.isCollapsed() === false
        ) {
          return;
        }
        const point = selection.anchor;
        const text = point.getNode();
        const link = text.getParent();
        const line = link?.getParent() ?? null;
        if (
          point.type !== "text" ||
          point.offset !== 0 ||
          $isElementNode(link) === false ||
          link.isInline() === false ||
          link.getFirstChild()?.is(text) !== true ||
          $isCmsLineNode(line) === false ||
          line.getFirstChild()?.is(link) !== true
        ) {
          return;
        }
        // a point move only: no tag
        point.set(line.getKey(), 0, "element");
        selection.focus.set(line.getKey(), 0, "element");
      },
      { discrete: true }
    );
  };
  // F11: a keyless delete over a node selection that holds a rule runs as
  // Backspace or Delete does (Lexical leaves a node selection to the
  // browser); over a range, the delete command Lexical dispatches next runs
  // as the key ($deleteWithNoKey). An image or figure selected alone keeps
  // the field's own delete, and a delete during a composition is left as
  // it is
  const onKeylessDelete = (event: InputEvent, isBackward: boolean) => {
    keylessDeletes.delete(editor);
    if (
      event.target !== event.currentTarget ||
      editor.isComposing() ||
      editor.isEditable() === false
    ) {
      return;
    }
    const arriving = editor.getEditorState().read(() => {
      const selection = $getSelection();
      if ($isNodeSelection(selection)) {
        return selection.getNodes().some($isHorizontalRuleNode)
          ? ("rule" as const)
          : undefined;
      }
      if ($isRangeSelection(selection) === false) {
        return;
      }
      const { anchor } = selection;
      return {
        caret: selection.isCollapsed()
          ? { key: anchor.key, offset: anchor.offset, type: anchor.type }
          : null,
      };
    });
    if (arriving === "rule") {
      const key = deleteKey(isBackward);
      editor.dispatchCommand(
        isBackward ? KEY_BACKSPACE_COMMAND : KEY_DELETE_COMMAND,
        key
      );
      if (key.defaultPrevented) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
      return;
    }
    if (arriving !== undefined) {
      keylessDeletes.set(editor, { event, isBackward, ...arriving });
    }
  };
  const onBeforeInput = (event: InputEvent) => {
    if (
      event.inputType === "deleteContentBackward" ||
      event.inputType === "deleteContentForward"
    ) {
      onKeylessDelete(event, event.inputType === "deleteContentBackward");
      return;
    }
    // Safari's text replacement over a range: the controlled text
    // insertion, so the removal is marked like typed text (5.4)
    if (
      event.inputType === "insertText" &&
      event.data === null &&
      event.dataTransfer !== null
    ) {
      const ranged = editor.getEditorState().read(() => {
        const selection = $getSelection();
        return (
          $isRangeSelection(selection) && selection.isCollapsed() === false
        );
      });
      if (ranged) {
        event.preventDefault();
        event.stopImmediatePropagation();
        editor.dispatchCommand(
          CONTROLLED_TEXT_INSERTION_COMMAND,
          event.dataTransfer.getData("text/plain")
        );
      }
      return;
    }
    if (event.inputType !== "insertText" || event.data === null) {
      return;
    }
    let handled = false;
    editor.update(() => {
      const selection = $getSelection();
      if ($isNodeSelection(selection) === false) {
        return;
      }
      // K8, D15: in ordinary content too, at the twin caret
      if ($twinCaretForText() === false) {
        const node = selection.getNodes().at(-1);
        if (
          node === undefined ||
          isBlockDecorator(node) === false ||
          isLinedContainer(node.getParent()) === false
        ) {
          return;
        }
        $nodeSelectionIntoLine(false, true);
      }
      const range = $getSelection();
      if ($isRangeSelection(range)) {
        range.insertText(event.data ?? "");
        handled = true;
      }
    });
    if (handled) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  };
  // Lexical's cleanup calls the listener with (null, root)
  return editor.registerRootListener((root, previous) => {
    keylessDeletes.delete(editor);
    previous?.removeEventListener("compositionstart", onCompositionStart, true);
    previous?.removeEventListener(
      "beforeinput",
      onBeforeInput as EventListener,
      true
    );
    root?.addEventListener("compositionstart", onCompositionStart, true);
    root?.addEventListener("beforeinput", onBeforeInput as EventListener, true);
  });
};
