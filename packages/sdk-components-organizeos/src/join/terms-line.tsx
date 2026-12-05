import {
  forwardRef,
  useCallback,
  useRef,
  type ComponentProps,
  type CSSProperties,
  type ElementRef,
} from "react";
import { useRegisterPart } from "../form/context";
import { useMergedRef } from "../form/merge-ref";
import { privacyUrl, termsUrl } from "./states";

const linkStyle: CSSProperties = {
  color: "inherit",
  textDecoration: "underline",
};

type TermsLineProps = ComponentProps<"p">;

/**
 * Terms: the Join Form's fixed line. Its words and its two links are the
 * package's own, so neither the panel nor a pasted prop can change them; the
 * designer styles the line, and the links inherit. It registers with its
 * root, which never posts while the line is missing or hidden: the post's
 * `accept_terms` stands for the line the visitor saw.
 */
export const TermsLine = forwardRef<ElementRef<"p">, TermsLineProps>(
  (
    {
      // children are ignored: the sentence is fixed
      children: _children,
      href: _href,
      appOrigin: _appOrigin,
      ...props
    }: TermsLineProps & { href?: unknown; appOrigin?: unknown },
    forwardedRef
  ) => {
    const elementRef = useRef<HTMLParagraphElement | null>(null);
    const ref = useMergedRef(forwardedRef, elementRef);
    const element = useCallback(() => elementRef.current, []);
    useRegisterPart({ kind: "terms", element });
    return (
      <p {...props} ref={ref}>
        By joining, you agree to the{" "}
        <a
          href={termsUrl}
          target="_blank"
          rel="noopener noreferrer"
          style={linkStyle}
        >
          Terms of Service
        </a>{" "}
        and have read the{" "}
        <a
          href={privacyUrl}
          target="_blank"
          rel="noopener noreferrer"
          style={linkStyle}
        >
          Privacy Policy
        </a>
        .
      </p>
    );
  }
);

TermsLine.displayName = "TermsLine";
