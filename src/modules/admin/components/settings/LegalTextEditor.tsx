/**
 * @file Word-processor style editor for one legal text. The admin never sees HTML.
 */
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import { useTranslation } from "react-i18next";
import {
  Bold,
  ChevronDown,
  Italic,
  Link2,
  List,
  ListOrdered,
  Redo2,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { isSamePage, legalExtensions } from "@modules/settings/lib/legalEditor";
import {
  fillVariables,
  fromEditorHtml,
  LEGAL_VARIABLES,
  toEditorHtml,
  toLinkAddress,
  type LegalVariable,
} from "@modules/settings/lib/legalHtml";
import { cn } from "@shared/lib/utils";

interface ToolProps {
  icon: LucideIcon;
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

function Tool({ icon: Icon, label, active, disabled, onClick }: ToolProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      disabled={disabled}
      // Keeps the selection in the text while the button is pressed.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={cn(
        "inline-flex size-8 items-center justify-center rounded-[var(--radius-sm)] outline-none hover:bg-[var(--color-divider)] focus-visible:ring-2 focus-visible:ring-[var(--color-brand-blue)]/40 disabled:pointer-events-none disabled:opacity-40",
        active && "bg-[var(--color-brand-blue)] text-white hover:bg-[var(--color-brand-blue)]",
      )}
    >
      <Icon className="size-4" aria-hidden />
    </button>
  );
}

interface LinkRowProps {
  editor: Editor;
  values: Record<LegalVariable, string>;
  onClose: () => void;
}

function LinkRow({ editor, values, onClose }: LinkRowProps) {
  const { t } = useTranslation();
  const href = String(editor.getAttributes("link").href ?? "");
  const shown = fillVariables(href, values).replace(/^mailto:/i, "");
  const [draft, setDraft] = useState(shown);
  const [invalid, setInvalid] = useState(false);

  const apply = () => {
    if (draft === shown && href) return onClose();
    const address = toLinkAddress(draft);
    if (!address) return setInvalid(true);
    const chain = editor.chain().focus().extendMarkRange("link");
    if (editor.state.selection.empty && !href) {
      const mark = { type: "link", attrs: { href: address } };
      chain.insertContent({ type: "text", text: draft.trim(), marks: [mark] }).run();
    } else {
      chain.setLink({ href: address }).run();
    }
    onClose();
  };
  const remove = () => {
    editor.chain().focus().extendMarkRange("link").unsetLink().run();
    onClose();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Enter" && event.key !== "Escape") return;
    // Enter must not submit the settings form around the editor.
    event.preventDefault();
    if (event.key === "Enter") apply();
    else onClose();
  };

  return (
    <div className="space-y-1 border-b border-[var(--color-divider)] p-2">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          autoFocus
          dir="ltr"
          value={draft}
          aria-label={t("superAdmin.settings.editor.linkAddress")}
          aria-invalid={invalid}
          placeholder={t("superAdmin.settings.editor.linkAddress")}
          onChange={(event) => {
            setDraft(event.target.value);
            setInvalid(false);
          }}
          onKeyDown={onKeyDown}
          className="min-w-40 flex-1"
        />
        <Button type="button" size="sm" onClick={apply}>
          {t("superAdmin.settings.editor.linkApply")}
        </Button>
        {href && (
          <Button type="button" size="sm" variant="outline" onClick={remove}>
            {t("superAdmin.settings.editor.linkRemove")}
          </Button>
        )}
      </div>
      {invalid && (
        <p role="alert" className="text-xs text-[var(--color-danger-500)]">
          {t("superAdmin.settings.editor.linkInvalid")}
        </p>
      )}
    </div>
  );
}

function Toolbar({ editor, values }: Pick<LinkRowProps, "editor" | "values">) {
  const { t, i18n } = useTranslation();
  const [linking, setLinking] = useState(false);
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      heading: current.isActive("heading", { level: 2 }),
      subheading: current.isActive("heading", { level: 3 }),
      bold: current.isActive("bold"),
      italic: current.isActive("italic"),
      bullets: current.isActive("bulletList"),
      numbers: current.isActive("orderedList"),
      link: current.isActive("link"),
      canUndo: current.can().undo(),
      canRedo: current.can().redo(),
    }),
  });
  const run = () => editor.chain().focus();
  const label = (key: string) => t(`superAdmin.settings.editor.${key}`);
  const divider: ReactNode = (
    <span aria-hidden className="mx-1 h-5 w-px bg-[var(--color-divider)]" />
  );

  return (
    <>
      <div
        role="toolbar"
        aria-label={label("toolbar")}
        dir={i18n.dir()}
        className="flex flex-wrap items-center gap-0.5 border-b border-[var(--color-divider)] bg-[var(--color-surface-2)] p-1.5"
      >
        <DropdownMenu dir={i18n.dir()}>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              title={label("style")}
              className="h-8 min-w-28 justify-between px-2"
            >
              {label(state.heading ? "heading" : state.subheading ? "subheading" : "normal")}
              <ChevronDown className="size-4" aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" onCloseAutoFocus={(event) => event.preventDefault()}>
            <DropdownMenuItem onSelect={() => run().setParagraph().run()}>
              {label("normal")}
            </DropdownMenuItem>
            <DropdownMenuItem
              className="text-lg font-bold"
              onSelect={() => run().setHeading({ level: 2 }).run()}
            >
              {label("heading")}
            </DropdownMenuItem>
            <DropdownMenuItem
              className="text-base font-semibold"
              onSelect={() => run().setHeading({ level: 3 }).run()}
            >
              {label("subheading")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {divider}
        <Tool
          icon={Bold}
          label={label("bold")}
          active={state.bold}
          onClick={() => run().toggleBold().run()}
        />
        <Tool
          icon={Italic}
          label={label("italic")}
          active={state.italic}
          onClick={() => run().toggleItalic().run()}
        />
        <Tool
          icon={List}
          label={label("bullets")}
          active={state.bullets}
          onClick={() => run().toggleBulletList().run()}
        />
        <Tool
          icon={ListOrdered}
          label={label("numbers")}
          active={state.numbers}
          onClick={() => run().toggleOrderedList().run()}
        />
        <Tool
          icon={Link2}
          label={label("link")}
          active={state.link}
          onClick={() => setLinking((open) => !open)}
        />
        {divider}
        <Tool
          icon={i18n.dir() === "rtl" ? Redo2 : Undo2}
          label={label("undo")}
          disabled={!state.canUndo}
          onClick={() => run().undo().run()}
        />
        <Tool
          icon={i18n.dir() === "rtl" ? Undo2 : Redo2}
          label={label("redo")}
          disabled={!state.canRedo}
          onClick={() => run().redo().run()}
        />
        {divider}
        <DropdownMenu dir={i18n.dir()}>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="sm" className="h-8 px-2">
              {label("insert")}
              <ChevronDown className="size-4" aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" onCloseAutoFocus={(event) => event.preventDefault()}>
            {LEGAL_VARIABLES.map((name) => (
              <DropdownMenuItem
                key={name}
                onSelect={() => run().insertContent({ type: "variable", attrs: { name } }).run()}
              >
                {label(`variables.${name}`)}
                <span className="ms-auto ps-4 text-xs text-[var(--color-muted)]">
                  {values[name]}
                </span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {linking && <LinkRow editor={editor} values={values} onClose={() => setLinking(false)} />}
    </>
  );
}

const PAGE_STYLE =
  "min-h-full px-4 py-3 text-sm leading-7 outline-none [&_a]:text-[var(--color-brand-blue)] [&_a]:underline [&_blockquote]:border-s-4 [&_blockquote]:ps-3 [&_h2]:mt-5 [&_h2]:mb-1 [&_h2]:text-lg [&_h2]:font-bold [&_h3]:mt-4 [&_h3]:mb-1 [&_h3]:text-base [&_h3]:font-semibold [&_ol]:list-decimal [&_ol]:ps-6 [&_p]:my-2 [&_li>p]:my-1 [&_section:first-child>h2]:mt-0 [&>h2:first-child]:mt-0 [&_ul]:list-disc [&_ul]:ps-6";

interface Props {
  /** Stored HTML, with `{{…}}` placeholders. */
  value: string;
  onChange: (html: string) => void;
  dir: "rtl" | "ltr";
  label: string;
  values: Record<LegalVariable, string>;
  disabled: boolean;
}

export function LegalTextEditor({ value, onChange, dir, label, values, disabled }: Props) {
  const { t } = useTranslation();
  const [extensions] = useState(() => {
    const show = (name: LegalVariable) => ({
      value: values[name],
      label: t(`superAdmin.settings.editor.variables.${name}`),
    });
    return legalExtensions({
      WebsiteName: show("WebsiteName"),
      SupportEmail: show("SupportEmail"),
      LastUpdated: show("LastUpdated"),
    });
  });
  // What the editor holds: `source` is the stored text it was loaded from and
  // `loaded` the same text as the editor writes it, before any edit.
  const held = useRef({ source: value, loaded: "", current: value });
  const [simplified, setSimplified] = useState(false);

  const editor = useEditor({
    extensions,
    content: toEditorHtml(value),
    editable: !disabled,
    editorProps: {
      attributes: {
        dir,
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": label,
        class: PAGE_STYLE,
      },
    },
    onCreate: ({ editor: created }) => {
      held.current.loaded = fromEditorHtml(created.getHTML());
      setSimplified(!isSamePage(toStoredPage(value), held.current.loaded));
    },
    onUpdate: ({ editor: updated }) => {
      const html = fromEditorHtml(updated.getHTML());
      // Undoing every edit gives back the stored text itself, so nothing is left to save.
      const next = html === held.current.loaded ? held.current.source : html;
      held.current.current = next;
      onChange(next);
    },
  });

  useEffect(() => {
    editor.setEditable(!disabled, false);
  }, [editor, disabled]);

  // Discarded edits, or a newer text from the server.
  useEffect(() => {
    if (value === held.current.current) return;
    editor.commands.setContent(toEditorHtml(value), { emitUpdate: false });
    held.current = {
      source: value,
      loaded: fromEditorHtml(editor.getHTML()),
      current: value,
    };
  }, [editor, value]);

  return (
    <div className="space-y-2">
      <div className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-divider)] bg-white focus-within:border-[var(--color-brand-blue)]">
        {!disabled && <Toolbar editor={editor} values={values} />}
        <EditorContent editor={editor} className="h-[32rem] overflow-y-auto [&>div]:min-h-full" />
      </div>
      {simplified && (
        <p className="text-xs text-[var(--color-warning-500)]">
          {t("superAdmin.settings.editor.simplified")}
        </p>
      )}
    </div>
  );
}

/** Plain stored text has no tags to compare, so compare the page made from it. */
function toStoredPage(value: string): string {
  return fromEditorHtml(toEditorHtml(value));
}
