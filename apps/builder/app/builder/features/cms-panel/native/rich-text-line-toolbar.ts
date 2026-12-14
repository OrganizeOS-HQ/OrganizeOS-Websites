// The Divider handler, Block type's line rules and list off's unwrap.
import { $isCodeNode } from "@lexical/code";
import { $isListItemNode, $isListNode } from "@lexical/list";
import { $createHorizontalRuleNode } from "@lexical/react/LexicalHorizontalRuleNode";
import { $isHeadingNode, $isQuoteNode } from "@lexical/rich-text";
import { $dfs, $findMatchingParent } from "@lexical/utils";
import {
  $createParagraphNode,
  $getSelection,
  $isDecoratorNode,
  $isElementNode,
  $isParagraphNode,
  $isRangeSelection,
  $isRootOrShadowRoot,
  $isTextNode,
  $splitNode,
  ElementNode,
  type LexicalNode,
  type PointType,
  type RangeSelection,
} from "lexical";
import {
  $createCmsLineNode,
  $isCmsLineNode,
  isLinedContainer,
} from "./rich-text-line-node";
import { $unwrapLines } from "./rich-text-line-normalise";
import {
  $paragraphAtCaretWithNoTextPlace,
  $resolveLinedPoints,
} from "./rich-text-line-points";
import { $endsInOrder } from "./rich-text-line-removal";
import { RICH_TEXT_MAX_DEPTH } from "./rich-text-nodes";

export type BlockType = "paragraph" | "h2" | "h3" | "h4" | "quote" | "code";

// Paragraph on a line writes nothing: a line already is its
// container's paragraph (D2, D13)
const lineOf = (point: PointType) =>
  $isCmsLineNode(point.getNode())
    ? point.getNode()
    : $findMatchingParent(point.getNode(), $isCmsLineNode);

/**
 * Paragraph on a quote's line unwraps the quote's lines first (round 9).
 */
export const $unwrapQuoteLinesForParagraph = (
  selection: RangeSelection
): void => {
  // text directly in a quote has the quote as its block: Paragraph there
  // unwraps the quote, as at the head, so the quote's lines give way first
  for (const point of [selection.anchor, selection.focus]) {
    const quote = lineOf(point)?.getParent() ?? null;
    if ($isQuoteNode(quote)) {
      $unwrapLines(quote.getChildren());
    }
  }
};

/**
 * At the head, Block type acts on the nearest ancestor that holds inline
 * content first (Lexical's `$setBlocksType`). `node` holds it once the
 * quote's lines have given way: a line counts as its first content.
 */
const $holdsInlineFirst = (node: LexicalNode) => {
  if (
    $isElementNode(node) === false ||
    $isRootOrShadowRoot(node) ||
    node.isInline()
  ) {
    return false;
  }
  let first = node.getFirstChild();
  while ($isCmsLineNode(first)) {
    first = first.getFirstChild() ?? first.getNextSibling();
  }
  return (
    first === null ||
    $isTextNode(first) ||
    ($isElementNode(first) || $isDecoratorNode(first) ? first.isInline() : true)
  );
};

/** The lined quote a point stands in: its line's quote, or the quote it is an element point on. */
const $quoteOfPoint = (point: PointType) => {
  const line = lineOf(point);
  const node = line === null ? point.getNode() : line.getParent();
  return $isQuoteNode(node) ? node : null;
};

/**
 * T46.1, T47.6 (D2, D19): Paragraph in a quote whose lines give way first
 * finds no block to act on where the head finds none (the quote starts
 * with a block, as `<blockquote><h3>H0w</h3>X1w</blockquote>`, nothing
 * around it holds inline content first, and the selection holds no block
 * of its own): it changes nothing, decided before any node is touched.
 * Both ends stand in such a quote: at a caret or over a range in its
 * lines, or at an element point on it (an empty line after the heading).
 * True when it is refused.
 */
export const $refuseParagraphInQuote = (): boolean => {
  const selection = $getSelection();
  if ($isRangeSelection(selection) === false) {
    return false;
  }
  const quotes = [selection.anchor, selection.focus].map($quoteOfPoint);
  if (quotes.some((quote) => quote === null)) {
    return false;
  }
  for (const quote of quotes) {
    for (
      let node: LexicalNode | null = quote;
      node !== null;
      node = node.getParent()
    ) {
      if ($holdsInlineFirst(node)) {
        return false;
      }
    }
  }
  // a block the selection reaches acts at the head (a heading in the
  // range becomes a paragraph); the quote's own lines give way first
  return selection
    .getNodes()
    .every((node) =>
      $isCmsLineNode(node)
        ? $isQuoteNode(node.getParent())
        : $holdsInlineFirst(node) === false
    );
};

/**
 * A block Block type replaces (Lexical's `$setBlocksType`, its
 * `INTERNAL_$isBlock`): a block decorator, or a block element whose first
 * child is inline content or nothing.
 */
export const $isReplacedBlock = (node: LexicalNode) => {
  if ($isDecoratorNode(node)) {
    return node.isInline() === false;
  }
  if ($isElementNode(node) === false || $isRootOrShadowRoot(node)) {
    return false;
  }
  const first = node.getFirstChild();
  return (
    node.isInline() === false &&
    node.canBeEmpty() !== false &&
    (first === null ||
      $isTextNode(first) ||
      ($isElementNode(first) || $isDecoratorNode(first)
        ? first.isInline()
        : true))
  );
};

/**
 * D19: Paragraph changes nothing where every block it would replace (the
 * blocks the selection holds and the anchor's own block) already is a
 * paragraph and neither end stands in a line (a quote's lines give way
 * first): it writes nothing, decided before any node is touched. True when
 * it changes nothing.
 */
export const $paragraphChangesNothing = (
  selection: RangeSelection
): boolean => {
  if (lineOf(selection.anchor) !== null || lineOf(selection.focus) !== null) {
    return false;
  }
  const blocks = selection.getNodes().filter($isReplacedBlock);
  const anchorBlock = $findMatchingParent(
    selection.anchor.getNode(),
    $isReplacedBlock
  );
  if (anchorBlock !== null) {
    blocks.push(anchorBlock);
  }
  return (
    blocks.length > 0 &&
    blocks.every((block) => block.getType() === "paragraph")
  );
};

/**
 * A quote made in place of `line` would stand at the nesting the depth
 * limit's lift removes (the lift's own count, `nestingOf`, and its bound).
 * A quote after a nested list in its item leaves the lists around it, as
 * the count reads it; a line there is counted with them.
 */
const $quoteWouldLift = (
  line: LexicalNode,
  nestingOf: (node: LexicalNode) => number
) => {
  if (
    $isListItemNode(line.getParent()) &&
    line.getPreviousSiblings().some($isListNode)
  ) {
    return false;
  }
  return nestingOf(line) >= RICH_TEXT_MAX_DEPTH - 1;
};

/**
 * Block type that changes nothing writes nothing (D19); true when it is
 * refused. `nestingOf` is the depth limit's count of the lists and quotes
 * around a node.
 */
export const $refuseBlockTypeOnLine = (
  block: BlockType,
  nestingOf?: (node: LexicalNode) => number
): boolean => {
  const selection = $getSelection();
  if ($isRangeSelection(selection) === false) {
    return false;
  }
  // T45.4: Quote on a line whose quote would stand at the nesting the
  // depth limit's lift removes changes nothing: the lift would take the
  // quote back (an empty line) or turn it into items (a line with text),
  // so it is refused before anything is touched (first example: d7 TR el2)
  if (block === "quote" && nestingOf !== undefined) {
    for (const point of [selection.anchor, selection.focus]) {
      const line = lineOf(point);
      if (line !== null && $quoteWouldLift(line, nestingOf)) {
        return true;
      }
    }
  }
  // Block type that changes nothing writes nothing (D19): Paragraph on
  // a line or on a paragraph
  const isParagraphish = (point: PointType) =>
    lineOf(point) !== null ||
    ($findMatchingParent(point.getNode(), $isParagraphNode) !== null &&
      $findMatchingParent(point.getNode(), (node) => isLinedContainer(node)) !==
        null);
  if (
    block === "paragraph" &&
    isParagraphish(selection.anchor) &&
    isParagraphish(selection.focus)
  ) {
    return true;
  }
  // a code block holds no image: Code on a line that holds only images
  // changes nothing (D2); a line with text beside an image converts as a
  // paragraph with one does at the head (M7b), the image left behind
  if (block === "code") {
    const line = $findMatchingParent(
      selection.anchor.getNode(),
      $isCmsLineNode
    );
    if (
      line !== null &&
      $isCmsLineNode(line) &&
      line.getChildrenSize() > 0 &&
      line
        .getChildren()
        .every(
          (child) => $isDecoratorNode(child) && child.getType() === "cms-image"
        )
    ) {
      return true;
    }
  }
  return false;
};

export type QuotedLines = { before: Set<string>; quoted: Set<string> };

/** The nodes before a block type and the inline content of lines that stand in quotes. */
export const $quotedLineContent = (): QuotedLines => {
  const before = new Set($dfs().map(({ node }) => node.getKey()));
  // the inline content of lines that stand in quotes
  const quotedLineContent = new Set(
    $dfs()
      .map(({ node }) => node)
      .filter(
        (node) =>
          $isCmsLineNode(node.getParent()) &&
          $isQuoteNode(node.getParent()?.getParent() ?? null)
      )
      .map((node) => node.getKey())
  );
  return { before, quoted: quotedLineContent };
};

export const $restoreLinesAfterBlockType = (lines: QuotedLines): void => {
  const { before, quoted: quotedLineContent } = lines;
  // a line in a quote is a paragraph of that quote: Quote adds no quote
  // inside it
  for (const { node } of $dfs()) {
    if (
      $isQuoteNode(node) &&
      before.has(node.getKey()) === false &&
      $isQuoteNode(node.getParent()) &&
      quotedLineContent.has(node.getFirstChild()?.getKey() ?? "")
    ) {
      node.replace($createCmsLineNode(), true);
    }
  }
  // a block made from a line takes no indent: the line reported its item's
  for (const { node } of $dfs()) {
    if (
      $isElementNode(node) &&
      before.has(node.getKey()) === false &&
      isLinedContainer(node.getParent()) &&
      node.getIndent() > 0
    ) {
      node.setIndent(0);
    }
  }
};

export const $unwrapListLinesAtCaret = (): void => {
  const selection = $getSelection();
  // the list's lines give way to their children first, so the list
  // comes off as at the head; the paragraphs it leaves hold no line
  const at = $isRangeSelection(selection) ? selection.anchor.getNode() : null;
  let list = at === null ? null : $findMatchingParent(at, $isListNode);
  while (list !== null) {
    const outer = $findMatchingParent(list.getParentOrThrow(), $isListNode);
    if (outer === null) {
      break;
    }
    list = outer;
  }
  if (list !== null) {
    for (const { node } of $dfs(list)) {
      if ($isListItemNode(node)) {
        $unwrapLines(node.getChildren());
      }
    }
  }
};

/** An empty block: a paragraph, heading or code block with nothing in it. */
const $isEmptyBlock = (node: LexicalNode) =>
  ($isParagraphNode(node) || $isHeadingNode(node) || $isCodeNode(node)) &&
  node.getChildrenSize() === 0;

/** A quote that holds only empty blocks. */
const $isQuoteOfEmptyBlocks = (node: LexicalNode) =>
  $isQuoteNode(node) && node.getChildren().every($isEmptyBlock);

/**
 * A new rule directly before `node`, at the root: every ancestor that
 * `node` starts is passed, and the first one it does not start is split
 * before it, so no empty copy is made on either side (T2).
 */
const $ruleBefore = (node: LexicalNode) => {
  let parent: ElementNode = node.getParentOrThrow();
  let offset = node.getIndexWithinParent();
  while ($isRootOrShadowRoot(parent) === false && offset === 0) {
    offset = parent.getIndexWithinParent();
    parent = parent.getParentOrThrow();
  }
  const rule = $createHorizontalRuleNode();
  if ($isRootOrShadowRoot(parent)) {
    parent.getChildAtIndex(offset)?.insertBefore(rule);
  } else {
    const [, right] = $splitNode(parent, offset);
    right.insertBefore(rule);
  }
};

/**
 * Divider (T2, F6; 15.8, U4, U5, U6): the rule's place at a collapsed caret.
 * The split goes up to the root at the caret and the rule stands at the
 * root between the halves; a half that would hold nothing is not made, so
 * no empty list, item, quote, heading or paragraph copy is left. The edge
 * of a block is its content's edge at any inline depth (a link's end is
 * its block's end).
 *
 * - A root paragraph's end keeps the head's write: the rule, then an empty
 *   paragraph with the caret in it.
 * - An empty block (a paragraph, item, heading, a quote's paragraph, a
 *   caret line) stays where it is and the rule goes directly after it
 *   (U5).
 * - Where nothing follows the rule, an empty paragraph follows it with the
 *   caret in it (U4); otherwise the caret is at the start of what follows.
 * - An ordered list split by the rule counts from 1 again: no start value
 *   is stored (U6).
 * - In a quote, a half that would hold only empty blocks (paragraphs,
 *   headings, code blocks) is not split off: they stay in the quote and the
 *   rule goes before the quote where only empty blocks precede the caret's
 *   place, after it where only empty blocks follow (U14, U16). A quote that
 *   holds only empty blocks gets the rule after it from its last block
 *   (U5).
 * - In a list item, a half that would hold nothing but a quote of only
 *   empty blocks is not split off: the quote stays with the item's text and
 *   the rule goes at the item's boundary on that side, before the item when
 *   that half would be the first, after it when it would be the last
 *   (U17). A quote alone in its item keeps U5's form.
 * - Where the rule goes before the caret's quote or item (U14, U17), the
 *   caret stays where it was; otherwise it follows the rule as below.
 * - At the point before a quote's leading rule, U1's paragraph is made in
 *   the quote with the caret in it and the rule goes before the quote; at
 *   the point after a quote's last rule, the paragraph is made there and
 *   the rule goes after the quote (O22).
 *
 * Over a range (U13) it acts as at a collapsed caret at the range's start,
 * its first point in document order whichever end is the anchor, with that
 * caret's resolution; the range's content is kept. No removal mark runs on
 * this command.
 */
export const $divider = (): boolean => {
  // U13: collapse to the range's start first, so no path below, and no
  // handler after this one, acts at the range or at its focus
  const selected = $getSelection();
  if ($isRangeSelection(selected) && selected.isCollapsed() === false) {
    const { start } = $endsInOrder(selected);
    const { key, offset, type } = start;
    selected.anchor.set(key, offset, type);
    selected.focus.set(key, offset, type);
    // the place a caret set at that point takes (D18 in a lined container,
    // section 6's edge-caret row elsewhere)
    $resolveLinedPoints(true);
  }
  // U1: at a caret beside a rule or figure with no text place on its side,
  // Divider acts in a new paragraph made there, with the head's write in it
  // (O5). Where that paragraph is the last child of a quote, Divider acts
  // as at a caret in a quote's empty last paragraph (T2, U5): the paragraph
  // stays where it was made and the rule goes after it, so no empty quote,
  // item or list copy is left. Where it is the first child of a quote (the
  // point before a quote's leading rule), the mirror: the paragraph stays
  // in the quote with the caret in it, and the rule goes before the quote,
  // split up to the root at that edge (T2, U13)
  if ($paragraphAtCaretWithNoTextPlace()) {
    const made = $getSelection();
    const paragraph = $isRangeSelection(made) ? made.anchor.getNode() : null;
    const quote = paragraph?.getParent() ?? null;
    if (
      paragraph !== null &&
      $isQuoteNode(quote) &&
      paragraph.getPreviousSibling() === null &&
      paragraph.getNextSibling() !== null
    ) {
      $ruleBefore(quote);
      paragraph.selectStart();
      return true;
    }
    if (
      paragraph === null ||
      paragraph.getNextSibling() !== null ||
      $isRootOrShadowRoot(paragraph.getParent())
    ) {
      return false;
    }
  }
  const selection = $getSelection();
  if ($isRangeSelection(selection) === false) {
    return false;
  }
  // a caret in a line: the container's lines give way to their text for
  // this update, and the line rules wrap what stays mixed again
  const line = $isCmsLineNode(selection.anchor.getNode())
    ? selection.anchor.getNode()
    : $findMatchingParent(selection.anchor.getNode(), $isCmsLineNode);
  const container = line?.getParent() ?? null;
  if (line !== null && container !== null) {
    $unwrapLines(container.getChildren());
  }
  const range = $getSelection();
  if ($isRangeSelection(range) === false || range.isCollapsed() === false) {
    return false;
  }
  const point = range.anchor;
  const at = point.getNode();
  let node: ElementNode;
  let offset: number;
  if (point.type === "text") {
    node = at.getParentOrThrow();
    if (point.offset === 0) {
      offset = at.getIndexWithinParent();
    } else if (point.offset >= at.getTextContentSize()) {
      offset = at.getIndexWithinParent() + 1;
    } else {
      const [left] = (
        $isTextNode(at) ? at.splitText(point.offset) : [at]
      ) as LexicalNode[];
      offset = left.getIndexWithinParent() + 1;
    }
  } else if ($isElementNode(at)) {
    node = at;
    offset = point.offset;
  } else {
    return false;
  }
  // the caret as it stands, for a rule that goes before its quote or item
  // (U14, U17)
  const caret = { key: point.key, offset: point.offset, type: point.type };
  // U5: an empty block stays, the rule directly after it
  if (node.getChildrenSize() === 0 && $isRootOrShadowRoot(node) === false) {
    offset = node.getIndexWithinParent() + 1;
    node = node.getParentOrThrow();
  }
  // climb while the caret is at a node's edge; where it stands inside
  // one, the split takes it up to the root
  let rootParagraphEnd = false;
  let caretStays = false;
  while ($isRootOrShadowRoot(node) === false) {
    const parent: ElementNode = node.getParentOrThrow();
    const inside = offset > 0 && offset < node.getChildrenSize();
    // U14, U16: a quote is not split where one half would hold only empty
    // blocks; they stay in the quote and the rule goes outside it on that
    // side (before it where only empty blocks precede, after it where only
    // empty blocks follow)
    if ($isQuoteNode(node) && inside) {
      const children = node.getChildren();
      if (children.slice(0, offset).every($isEmptyBlock)) {
        offset = 0;
        caretStays = true;
      } else if (children.slice(offset).every($isEmptyBlock)) {
        offset = node.getChildrenSize();
      }
    }
    // U17: a list item is not split where one half would hold nothing but
    // a quote of only empty blocks; the rule goes at the item's boundary on
    // that side
    if ($isListItemNode(node) && inside) {
      const children = node.getChildren();
      if (children.slice(0, offset).every($isQuoteOfEmptyBlocks)) {
        offset = 0;
        caretStays = true;
      } else if (children.slice(offset).every($isQuoteOfEmptyBlocks)) {
        offset = node.getChildrenSize();
        caretStays = false;
      }
    }
    if (offset === 0) {
      offset = node.getIndexWithinParent();
    } else if (offset >= node.getChildrenSize()) {
      rootParagraphEnd = $isParagraphNode(node) && $isRootOrShadowRoot(parent);
      offset = node.getIndexWithinParent() + 1;
    } else {
      break;
    }
    node = parent;
  }
  const rule = $createHorizontalRuleNode();
  if ($isRootOrShadowRoot(node)) {
    const before = node.getChildAtIndex(offset);
    if (before === null) {
      node.append(rule);
    } else {
      before.insertBefore(rule);
    }
  } else {
    const [, right] = $splitNode(node, offset);
    right.insertBefore(rule);
  }
  const next = rule.getNextSibling();
  if (caretStays) {
    // the caret stays where it was, in the quote or item after the new rule
    const stays = $getSelection();
    if ($isRangeSelection(stays)) {
      stays.anchor.set(caret.key, caret.offset, caret.type);
      stays.focus.set(caret.key, caret.offset, caret.type);
    }
  } else if (rootParagraphEnd || next === null) {
    const paragraph = $createParagraphNode();
    rule.insertAfter(paragraph);
    paragraph.select();
  } else if ($isElementNode(next)) {
    next.selectStart();
  } else {
    // a rule or a figure follows: the caret stands on the root directly
    // after the new rule, where the edge-caret rule places it
    const index = rule.getIndexWithinParent() + 1;
    rule.getParentOrThrow().select(index, index);
  }
  return true;
};
