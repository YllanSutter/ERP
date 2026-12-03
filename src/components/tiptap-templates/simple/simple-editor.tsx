"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { EditorContent, EditorContext, useEditor } from "@tiptap/react"
import type { Editor as TiptapEditor } from "@tiptap/core"

// --- Tiptap Core Extensions ---
import { StarterKit } from "@tiptap/starter-kit"
import { Image } from "@tiptap/extension-image"
import { CollapsibleTaskList } from "@/components/tiptap-node/task-list-node/task-list-node-extension"
import { TextAlign } from "@tiptap/extension-text-align"
import { Typography } from "@tiptap/extension-typography"
import { Highlight } from "@tiptap/extension-highlight"
import { Subscript } from "@tiptap/extension-subscript"
import { Superscript } from "@tiptap/extension-superscript"
import { Selection } from "@tiptap/extensions"
import { OutlineEditing } from "@/components/tiptap-extension/outline-editing"

// --- UI Primitives ---
import { Button } from "@/components/tiptap-ui-primitive/button"
import { Spacer } from "@/components/tiptap-ui-primitive/spacer"
import {
  Toolbar,
  ToolbarGroup,
  ToolbarSeparator,
} from "@/components/tiptap-ui-primitive/toolbar"

// --- Tiptap Node ---
import { ImageUploadNode } from "@/components/tiptap-node/image-upload-node/image-upload-node-extension"
import { CollapsibleHeading } from "@/components/tiptap-node/heading-node/heading-node-extension"
import { HorizontalRule } from "@/components/tiptap-node/horizontal-rule-node/horizontal-rule-node-extension"
import { CollapsibleTaskItem } from "@/components/tiptap-node/task-item-node/task-item-node-extension"
import "@/components/tiptap-node/blockquote-node/blockquote-node.scss"
import "@/components/tiptap-node/code-block-node/code-block-node.scss"
import "@/components/tiptap-node/horizontal-rule-node/horizontal-rule-node.scss"
import "@/components/tiptap-node/list-node/list-node.scss"
import "@/components/tiptap-node/image-node/image-node.scss"
import "@/components/tiptap-node/heading-node/heading-node.scss"
import "@/components/tiptap-node/paragraph-node/paragraph-node.scss"

// --- Tiptap UI ---
import { HeadingDropdownMenu } from "@/components/tiptap-ui/heading-dropdown-menu"
import { ImageUploadButton } from "@/components/tiptap-ui/image-upload-button"
import { ListDropdownMenu } from "@/components/tiptap-ui/list-dropdown-menu"
import { BlockquoteButton } from "@/components/tiptap-ui/blockquote-button"
import { CodeBlockButton } from "@/components/tiptap-ui/code-block-button"
import {
  ColorHighlightPopover,
  ColorHighlightPopoverContent,
  ColorHighlightPopoverButton,
} from "@/components/tiptap-ui/color-highlight-popover"
import {
  LinkPopover,
  LinkContent,
  LinkButton,
} from "@/components/tiptap-ui/link-popover"
import { MarkButton } from "@/components/tiptap-ui/mark-button"
import { TextAlignButton } from "@/components/tiptap-ui/text-align-button"
import { UndoRedoButton } from "@/components/tiptap-ui/undo-redo-button"

// --- Icons ---
import { ArrowLeftIcon } from "@/components/tiptap-icons/arrow-left-icon"
import { HighlighterIcon } from "@/components/tiptap-icons/highlighter-icon"
import { LinkIcon } from "@/components/tiptap-icons/link-icon"

// --- Hooks ---
import { useIsBreakpoint } from "@/hooks/use-is-breakpoint"
import { useWindowSize } from "@/hooks/use-window-size"
import { useCursorVisibility } from "@/hooks/use-cursor-visibility"

// --- Components ---

// --- Lib ---
import { handleImageUpload, MAX_FILE_SIZE } from "@/lib/tiptap-utils"

// --- Styles ---
import "@/components/tiptap-templates/simple/simple-editor.scss"
import { cn } from "@/lib/utils"
import { ListTree } from "lucide-react"

type SimpleEditorProps = {
  value: any
  onChange: (value: any) => void
  readOnly?: boolean
  className?: string
  showToolbar?: boolean
}

const extractPlainTextFromSlate = (nodes: any[]): string => {
  let text = ""

  const walk = (node: any) => {
    if (!node) return
    if (typeof node.text === "string") {
      text += node.text
    }
    if (Array.isArray(node.children)) {
      node.children.forEach((child: any) => walk(child))
    }
    if (
      node.type === "paragraph" ||
      node.type === "heading-one" ||
      node.type === "heading-two" ||
      node.type === "list-item" ||
      node.type === "task-item"
    ) {
      if (!text.endsWith("\n")) text += "\n"
    }
  }

  nodes.forEach((node) => walk(node))
  return text.replace(/\n+$/g, "").trim()
}

const parseIncomingValue = (value: any): string | Record<string, any> => {
  if (!value) return ""

  if (typeof value === "string") {
    const trimmed = value.trim()
    if (!trimmed) return ""

    try {
      const parsed = JSON.parse(trimmed)
      if (parsed && typeof parsed === "object" && parsed.type === "doc") return parsed
      if (Array.isArray(parsed)) return extractPlainTextFromSlate(parsed)
    } catch {
      // ignore JSON parse error and fall back
    }

    if (typeof window !== "undefined" && trimmed.startsWith("<")) {
      return trimmed
    }

    if (typeof window !== "undefined") {
      const text = new DOMParser().parseFromString(trimmed, "text/html").body.textContent || ""
      return text
    }

    return trimmed
  }

  if (Array.isArray(value)) return extractPlainTextFromSlate(value)
  if (value && typeof value === "object" && value.type === "doc") return value

  return ""
}

const MainToolbarContent = ({
  onHighlighterClick,
  onLinkClick,
  onOutlineClick,
  outlineOpen,
  hasHeadings,
  isMobile,
}: {
  onHighlighterClick: () => void
  onLinkClick: () => void
  onOutlineClick: () => void
  outlineOpen: boolean
  hasHeadings: boolean
  isMobile: boolean
}) => {
  return (
    <>
      <Spacer />

      <ToolbarGroup>
        <UndoRedoButton action="undo" />
        <UndoRedoButton action="redo" />
      </ToolbarGroup>

      <ToolbarSeparator />

      <ToolbarGroup>
        <HeadingDropdownMenu levels={[1, 2, 3, 4]} portal={isMobile} />
        <ListDropdownMenu
          types={["bulletList", "orderedList", "taskList"]}
          portal={isMobile}
        />
        <BlockquoteButton />
        <CodeBlockButton />
      </ToolbarGroup>

      <ToolbarSeparator />

      <ToolbarGroup>
        <MarkButton type="bold" />
        <MarkButton type="italic" />
        <MarkButton type="strike" />
        <MarkButton type="code" />
        <MarkButton type="underline" />
        {!isMobile ? (
          <ColorHighlightPopover />
        ) : (
          <ColorHighlightPopoverButton onClick={onHighlighterClick} />
        )}
        {!isMobile ? <LinkPopover /> : <LinkButton onClick={onLinkClick} />}
      </ToolbarGroup>

      <ToolbarSeparator />

      <ToolbarGroup>
        <MarkButton type="superscript" />
        <MarkButton type="subscript" />
      </ToolbarGroup>

      <ToolbarSeparator />

      <ToolbarGroup>
        <TextAlignButton align="left" />
        <TextAlignButton align="center" />
        <TextAlignButton align="right" />
        <TextAlignButton align="justify" />
      </ToolbarGroup>

      <ToolbarSeparator />

      <ToolbarGroup>
        <ImageUploadButton text="Add" />
      </ToolbarGroup>

      <Spacer />

      {isMobile && <ToolbarSeparator />}

      {hasHeadings && (
        <ToolbarGroup>
          <Button
            data-style="ghost"
            aria-label={outlineOpen ? "Fermer le sommaire" : "Ouvrir le sommaire"}
            aria-pressed={outlineOpen}
            tooltip={outlineOpen ? "Fermer le sommaire" : "Sommaire"}
            onClick={onOutlineClick}
          >
            <ListTree className="tiptap-button-icon" />
          </Button>
        </ToolbarGroup>
      )}
    </>
  )
}

const MobileToolbarContent = ({
  type,
  onBack,
}: {
  type: "highlighter" | "link"
  onBack: () => void
}) => (
  <>
    <ToolbarGroup>
      <Button data-style="ghost" onClick={onBack}>
        <ArrowLeftIcon className="tiptap-button-icon" />
        {type === "highlighter" ? (
          <HighlighterIcon className="tiptap-button-icon" />
        ) : (
          <LinkIcon className="tiptap-button-icon" />
        )}
      </Button>
    </ToolbarGroup>

    <ToolbarSeparator />

    {type === "highlighter" ? (
      <ColorHighlightPopoverContent />
    ) : (
      <LinkContent />
    )}
  </>
)

export function SimpleEditor({
  value,
  onChange,
  readOnly = false,
  className,
  showToolbar = true,
}: SimpleEditorProps) {
  const isMobile = useIsBreakpoint()
  const { height } = useWindowSize()
  const [mobileView, setMobileView] = useState<"main" | "highlighter" | "link">(
    "main"
  )
  const [outlineOpen, setOutlineOpen] = useState(false)
  const [headings, setHeadings] = useState<Array<{ pos: number; level: number; text: string }>>([])
  const toolbarRef = useRef<HTMLDivElement>(null)
  const lastValueRef = useRef<string | null>(null)
  const valueRef = useRef(value)
  valueRef.current = value
  const initialContent = useMemo(() => parseIncomingValue(value), [])

  const editor = useEditor({
    immediatelyRender: false,
    editorProps: {
      attributes: {
        autocomplete: "off",
        autocorrect: "off",
        autocapitalize: "off",
        "aria-label": "Main content area, start typing to enter text.",
        class: "simple-editor",
      },
    },
    extensions: [
      StarterKit.configure({
        horizontalRule: false,
        heading: false,
        link: {
          openOnClick: false,
          enableClickSelection: true,
        },
      }),
      HorizontalRule,
      CollapsibleHeading.configure({ levels: [1, 2, 3, 4] }),
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      CollapsibleTaskList,
      CollapsibleTaskItem.configure({ nested: true }),
      Highlight.configure({ multicolor: true }),
      Image,
      Typography,
      Superscript,
      Subscript,
      Selection,
      OutlineEditing,
      ImageUploadNode.configure({
        accept: "image/*",
        maxSize: MAX_FILE_SIZE,
        limit: 3,
        upload: handleImageUpload,
        onError: (error) => console.error("Upload failed:", error),
      }),
    ],
    content: initialContent,
    editable: !readOnly,
    onUpdate: ({ editor }: { editor: TiptapEditor }) => {
      // Mount-time normalisation of an empty field is not an edit (it would create a phantom draft).
      if (editor.isEmpty && !valueRef.current) return
      const serialized = JSON.stringify(editor.getJSON())
      lastValueRef.current = serialized
      if (!readOnly) onChange(serialized)
    },
  })

  const rect = useCursorVisibility({
    editor,
    overlayHeight: toolbarRef.current?.getBoundingClientRect().height ?? 0,
  })

  useEffect(() => {
    if (!isMobile && mobileView !== "main") {
      setMobileView("main")
    }
  }, [isMobile, mobileView])

  useEffect(() => {
    if (!editor) return
    editor.setEditable(!readOnly)
  }, [editor, readOnly])

  useEffect(() => {
    if (!editor) return
    const updateHeadings = () => {
      const next: Array<{ pos: number; level: number; text: string }> = []
      editor.state.doc.descendants((node, pos) => {
        if (node.type.name === "heading" && node.textContent.trim()) {
          next.push({ pos, level: Number(node.attrs.level) || 1, text: node.textContent.trim() })
        }
      })
      setHeadings(next)
      if (!next.length) setOutlineOpen(false)
    }
    updateHeadings()
    editor.on("transaction", updateHeadings)
    return () => { editor.off("transaction", updateHeadings) }
  }, [editor])

  useEffect(() => {
    if (!editor) return
    if (typeof value === "string" && lastValueRef.current === value) return
    const nextContent = parseIncomingValue(value)
    editor.commands.setContent(nextContent, { emitUpdate: false })
  }, [editor, value])

  return (
    <div className={cn("simple-editor-wrapper", className)}>
      <EditorContext.Provider value={{ editor }}>
        {showToolbar && !readOnly && (
          <Toolbar
            ref={toolbarRef}
            style={{
              ...(isMobile
                ? {
                    bottom: `calc(100% - ${height - rect.y}px)`,
                  }
                : {}),
            }}
          >
            {mobileView === "main" ? (
              <MainToolbarContent
                onHighlighterClick={() => setMobileView("highlighter")}
                onLinkClick={() => setMobileView("link")}
                onOutlineClick={() => setOutlineOpen((open) => !open)}
                outlineOpen={outlineOpen}
                hasHeadings={headings.length > 0}
                isMobile={isMobile}
              />
            ) : (
              <MobileToolbarContent
                type={mobileView === "highlighter" ? "highlighter" : "link"}
                onBack={() => setMobileView("main")}
              />
            )}
          </Toolbar>
        )}

        <div className={cn("simple-editor-layout", outlineOpen && "has-outline")}>
          <EditorContent
            editor={editor}
            role="presentation"
            className="simple-editor-content"
          />
          {outlineOpen && headings.length > 0 && (
            <aside className="rte-outline-sidebar" aria-label="Sommaire du document">
              <div className="rte-outline-heading">Sommaire</div>
              <nav>
                {headings.map((heading, index) => (
                  <button
                    type="button"
                    key={`${heading.pos}-${index}`}
                    className="rte-outline-entry"
                    style={{ paddingLeft: `${0.65 + (heading.level - 1) * 0.7}rem` }}
                    onClick={() => {
                      const element = editor?.view.nodeDOM(heading.pos) as HTMLElement | null
                      element?.scrollIntoView({ behavior: "smooth", block: "start" })
                    }}
                    title={heading.text}
                  >
                    {heading.text}
                  </button>
                ))}
              </nav>
            </aside>
          )}
        </div>
      </EditorContext.Provider>
    </div>
  )
}
