import { type ReactNode, useEffect, useRef } from "react";
import { useStore } from "@nanostores/react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
  Flex,
  Label as BaseLabel,
  SmallIconButton,
  SmallToggleButton,
  Text,
  Tooltip,
  theme,
  useIsTruncated,
  useSortable,
} from "@webstudio-is/design-system";
import {
  DragHandleIcon,
  LockIcon,
  PlusIcon,
  TrashIcon,
} from "@webstudio-is/icons";
import { $instances, $project, $props } from "~/shared/sync/data-stores";
import {
  $formsAccess,
  $formsCatalogs,
  loadFormsAccess,
  loadFormsCatalog,
} from "~/builder/features/organizeos-panel/form-settings";
import {
  joinFormComponent,
  listRootFields,
  removeSignupField,
  restoreJoinPart,
} from "~/builder/features/organizeos-panel/signup-fields";
import {
  type SiteFieldRow,
  addCatalogField,
  catalogAddOptions,
  formKindOf,
  moveSiteField,
  setSiteFieldRequired,
  siteFieldRows,
} from "~/builder/features/organizeos-panel/site-forms";
import { moveSiteFieldToStep } from "~/builder/features/organizeos-panel/form-steps";
import { VerticalLayout } from "../shared";
import { $selectedInstanceDataProp } from "./organizeos-record";

/**
 * OrganizeOS fork: the Fields list of a block marked as a site form
 * (docs/ORGANIZEOS-FORK.md section 9, "Site forms"; builder forms spec 9).
 * One row per key under the root, in tree order: a drag handle, the label,
 * a required toggle and a remove; a locked row (the catalog's, Email always)
 * shows a lock, no remove, and its toggle pressed and disabled. Add (+) lists
 * the catalog's fields the root lacks, standard first, then Custom. Each
 * change is one build transaction and one undo; the fields reach the live
 * form with the next publish. A Join Form's list ends with two rows that are
 * not Fields, Password and Terms (fork PR 3, P6).
 *
 * On a two-step root (two-step forms plan, Fork 1, P15) the rows go by
 * step: step 1's, a Join Form's Terms, a "Step 2" divider that cannot be
 * dragged, step 2's, a Join Form's Password. A row dropped past the divider
 * moves to that step (moveSiteFieldToStep), unless the drop is forbidden.
 */

/** A two-step list's entries, in the order they are drawn. */
type StepEntry =
  | { kind: "field"; id: string; row: SiteFieldRow; step: 1 | 2 }
  | { kind: "part"; id: string; part: "password" | "terms"; step: 1 | 2 }
  | { kind: "divider"; id: string };

const DIVIDER_ID = "__step_2__";

/**
 * Where a drop at `newIndex` of the entries (counted after the dragged one
 * is taken out) lands: the step past the divider or before it, and the key
 * of the field row it lands before on that step, if any.
 */
export const stepDropOf = (
  entries: readonly StepEntry[],
  draggedId: string,
  newIndex: number
): { step: 1 | 2; beforeKey?: string } => {
  const rest = entries.filter((entry) => entry.id !== draggedId);
  const dividerIndex = rest.findIndex((entry) => entry.kind === "divider");
  const step = dividerIndex !== -1 && newIndex > dividerIndex ? 2 : 1;
  const next = rest[newIndex];
  return next?.kind === "field" && next.step === step
    ? { step, beforeKey: next.row.key }
    : { step };
};

const RowLabel = ({ children }: { children: string }) => {
  const ref = useRef<HTMLDivElement>(null);
  const truncated = useIsTruncated(ref, children);
  const text = (
    <Text ref={ref} truncate css={{ flexGrow: 1, minWidth: 0 }}>
      {children}
    </Text>
  );
  return truncated ? <Tooltip content={children}>{text}</Tooltip> : text;
};

export const SiteFieldsControl = ({
  rootId,
  warning,
}: {
  rootId: string;
  /** The Fields row's warning line, drawn under the list. */
  warning?: ReactNode;
}) => {
  const instances = useStore($instances);
  const props = useStore($props);
  const project = useStore($project);
  const data = useStore($selectedInstanceDataProp);
  const kind = formKindOf(rootId, data);
  const projectId = project?.id;
  // F1 and F0, read once per project (and kind) and kept (form-settings.ts)
  const catalogs = useStore($formsCatalogs);
  const access = useStore($formsAccess);
  const catalog =
    projectId === undefined ? undefined : catalogs.get(`${projectId}:${kind}`);
  const smsAvailable =
    projectId !== undefined && access.get(projectId)?.smsAvailable === true;

  useEffect(() => {
    if (projectId === undefined) {
      return;
    }
    void loadFormsCatalog(projectId, kind);
    void loadFormsAccess(projectId);
  }, [projectId, kind]);

  // until F1 answers, the kind's own locks hold (Email, and Message on
  // Contact us)
  const rows = siteFieldRows(rootId, catalog, kind);
  const rootFields = listRootFields(rootId, instances, props);
  const twoStep = rootFields.twoStep === true;
  const join = instances.get(rootId)?.component === joinFormComponent;
  const smsKeys = (catalog?.fields ?? [])
    .filter((field) => field.consent === "sms")
    .map((field) => field.key);
  const entries: StepEntry[] = twoStep
    ? [
        ...rows
          .filter((row) => row.step !== 2)
          .map((row) => ({
            kind: "field" as const,
            id: row.key,
            row,
            step: 1 as const,
          })),
        ...(join && rootFields.hasTerms
          ? [
              {
                kind: "part" as const,
                id: "__terms__",
                part: "terms" as const,
                step: 1 as const,
              },
            ]
          : []),
        { kind: "divider" as const, id: DIVIDER_ID },
        ...rows
          .filter((row) => row.step === 2)
          .map((row) => ({
            kind: "field" as const,
            id: row.key,
            row,
            step: 2 as const,
          })),
        ...(join && rootFields.hasPassword
          ? [
              {
                kind: "part" as const,
                id: "__password__",
                part: "password" as const,
                step: 2 as const,
              },
            ]
          : []),
      ]
    : rows.map((row) => ({
        kind: "field" as const,
        id: row.key,
        row,
        step: 1 as const,
      }));
  const { sortableRefCallback, dragItemId, placementIndicator } = useSortable({
    items: entries.map((entry) => ({ id: entry.id })),
    onSort: (newIndex, oldIndex) => {
      const entry = entries[oldIndex];
      if (entry?.kind !== "field") {
        return;
      }
      if (twoStep === false) {
        void moveSiteField(rootId, entry.row.key, newIndex);
        return;
      }
      const { step, beforeKey } = stepDropOf(entries, entry.id, newIndex);
      void moveSiteFieldToStep(rootId, entry.row.key, step, beforeKey, {
        smsKeys,
      });
    },
  });
  const add =
    catalog === undefined
      ? undefined
      : catalogAddOptions(
          catalog,
          rows.map((row) => row.key),
          { smsAvailable }
        );
  // a Join Form's Password and Terms (fork PR 3, P6): never Fields, never
  // sent; a lock while there, a + to put one back while it is missing
  const joinParts =
    join && twoStep === false
      ? (() => {
          const { hasPassword, hasTerms } = listRootFields(
            rootId,
            instances,
            props
          );
          return [
            {
              part: "password" as const,
              label: "Password",
              present: hasPassword,
            },
            { part: "terms" as const, label: "Terms", present: hasTerms },
          ];
        })()
      : [];
  const canAdd =
    add !== undefined &&
    add.full === false &&
    add.standard.length + add.custom.length > 0;

  return (
    <VerticalLayout label={<BaseLabel>Fields</BaseLabel>}>
      <Flex direction="column" css={{ gap: theme.spacing[3], minWidth: 0 }}>
        <Flex
          direction="column"
          ref={sortableRefCallback}
          css={{ gap: theme.spacing[2], minWidth: 0 }}
        >
          {entries.map((entry) => {
            if (entry.kind === "divider") {
              // a sortable place, never a drag: no data-id
              return (
                <Flex
                  key={entry.id}
                  data-step-divider=""
                  align="center"
                  css={{ gap: theme.spacing[2], minWidth: 0 }}
                >
                  <Text variant="labels" color="subtle">
                    Step 2
                  </Text>
                </Flex>
              );
            }
            if (entry.kind === "part") {
              const label = entry.part === "password" ? "Password" : "Terms";
              return (
                <Flex
                  key={entry.id}
                  data-join-part={entry.part}
                  align="center"
                  css={{ gap: theme.spacing[2], minWidth: 0 }}
                >
                  <RowLabel>{label}</RowLabel>
                  <Tooltip content="Locked">
                    <span aria-label="Locked" role="img">
                      <LockIcon />
                    </span>
                  </Tooltip>
                </Flex>
              );
            }
            const { row } = entry;
            return (
              <Flex
                key={row.key}
                data-id={row.key}
                data-site-field={row.key}
                align="center"
                css={{
                  gap: theme.spacing[2],
                  minWidth: 0,
                  opacity: dragItemId === row.key ? 0.5 : 1,
                }}
              >
                <DragHandleIcon aria-hidden />
                <RowLabel>{row.label}</RowLabel>
                <Tooltip content="Required">
                  <SmallToggleButton
                    aria-label="Required"
                    pressed={row.required || row.locked}
                    disabled={row.locked}
                    onPressedChange={(pressed) => {
                      void setSiteFieldRequired(rootId, row.key, pressed);
                    }}
                    icon={<Text>*</Text>}
                  />
                </Tooltip>
                {row.locked ? (
                  <Tooltip content="Locked">
                    <span aria-label="Locked" role="img">
                      <LockIcon />
                    </span>
                  </Tooltip>
                ) : (
                  <Tooltip content="Remove">
                    <SmallIconButton
                      aria-label="Remove"
                      icon={<TrashIcon />}
                      onClick={() => {
                        void removeSignupField(rootId, row.key);
                      }}
                    />
                  </Tooltip>
                )}
              </Flex>
            );
          })}
          {placementIndicator}
        </Flex>
        {joinParts.length > 0 && (
          <Flex direction="column" css={{ gap: theme.spacing[2], minWidth: 0 }}>
            {joinParts.map(({ part, label, present }) => (
              <Flex
                key={part}
                data-join-part={part}
                align="center"
                css={{ gap: theme.spacing[2], minWidth: 0 }}
              >
                <RowLabel>{label}</RowLabel>
                {present ? (
                  <Tooltip content="Locked">
                    <span aria-label="Locked" role="img">
                      <LockIcon />
                    </span>
                  </Tooltip>
                ) : (
                  <Tooltip content={`Add ${label}`}>
                    <SmallIconButton
                      aria-label={`Add ${label}`}
                      icon={<PlusIcon />}
                      onClick={() => {
                        void restoreJoinPart(rootId, part);
                      }}
                    />
                  </Tooltip>
                )}
              </Flex>
            ))}
          </Flex>
        )}
        <DropdownMenu>
          <Tooltip content="Add field">
            <DropdownMenuTrigger asChild disabled={canAdd === false}>
              <SmallIconButton aria-label="Add field" icon={<PlusIcon />} />
            </DropdownMenuTrigger>
          </Tooltip>
          <DropdownMenuContent align="start">
            {add?.standard.map((field) => (
              <DropdownMenuItem
                key={field.key}
                onSelect={() => {
                  void addCatalogField(rootId, field);
                }}
              >
                {field.label}
              </DropdownMenuItem>
            ))}
            {add !== undefined && add.custom.length > 0 && (
              <DropdownMenuLabel>Custom</DropdownMenuLabel>
            )}
            {add?.custom.map((field) => (
              <DropdownMenuItem
                key={field.key}
                onSelect={() => {
                  void addCatalogField(rootId, field);
                }}
              >
                {field.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        {warning}
      </Flex>
    </VerticalLayout>
  );
};
