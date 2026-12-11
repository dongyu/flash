import { useEffect, useMemo, useState } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import { BubbleMenu } from '@tiptap/react/menus'
import Image from '@tiptap/extension-image'
import Placeholder from '@tiptap/extension-placeholder'
import { Table } from '@tiptap/extension-table'
import TableCell from '@tiptap/extension-table-cell'
import TableHeader from '@tiptap/extension-table-header'
import TableRow from '@tiptap/extension-table-row'
import StarterKit from '@tiptap/starter-kit'
import {
  BoldIcon,
  Code2Icon,
  CodeIcon,
  Heading1Icon,
  Heading2Icon,
  Heading3Icon,
  ImageIcon,
  ItalicIcon,
  LinkIcon,
  ListIcon,
  ListOrderedIcon,
  Loader2Icon,
  MinusIcon,
  QuoteIcon,
  Redo2Icon,
  StrikethroughIcon,
  TableIcon,
  Trash2Icon,
  UnderlineIcon,
  Undo2Icon,
  UnlinkIcon,
} from 'lucide-react'

import { Alert, AlertDescription } from '#/components/ui/alert'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#/components/ui/select'
import { extractPlainTextFromHtml } from '#/lib/cms-html'
import { uploadMediaFile } from '#/lib/cms-media'
import { getErrorMessage } from '#/lib/error-message'
import { cn } from '#/lib/utils'

export interface RichTextEditorProps {
  value: string
  onChange: (html: string) => void
  onRequestMediaPicker?: () => void
  pendingInsertImage?: { url: string; alt?: string | null } | null
  onPendingImageConsumed?: () => void
  disabled?: boolean
  canUploadMedia?: boolean
  placeholder?: string
}

const CODE_LANGUAGE_ITEMS = [
  { value: 'plaintext', label: 'Plain Text' },
  { value: 'typescript', label: 'TypeScript' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'tsx', label: 'TSX' },
  { value: 'bash', label: 'Bash' },
  { value: 'json', label: 'JSON' },
  { value: 'sql', label: 'SQL' },
  { value: 'css', label: 'CSS' },
  { value: 'html', label: 'HTML' },
  { value: 'python', label: 'Python' },
]

function ToolbarButton({
  active = false,
  disabled = false,
  onClick,
  label,
  children,
}: {
  active?: boolean
  disabled?: boolean
  onClick: () => void
  label: string
  children: React.ReactNode
}) {
  return (
    <Button
      type="button"
      variant={active ? 'secondary' : 'ghost'}
      size="sm"
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
      aria-pressed={active}
      title={label}
      className="h-8 px-2"
    >
      {children}
    </Button>
  )
}

export function RichTextEditor({
  value,
  onChange,
  onRequestMediaPicker,
  pendingInsertImage,
  onPendingImageConsumed,
  disabled = false,
  canUploadMedia = true,
  placeholder = '开始撰写正文内容，支持直接粘贴或拖拽图片...',
}: RichTextEditorProps) {
  const [linkInputOpen, setLinkInputOpen] = useState(false)
  const [linkUrl, setLinkUrl] = useState('')
  const [uploadingImage, setUploadingImage] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)

  const editor = useEditor({
    immediatelyRender: false,
    editable: !disabled,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        codeBlock: { languageClassPrefix: 'language-' },
        link: {
          openOnClick: false,
          autolink: true,
        },
        underline: {},
      }),
      Image.configure({
        inline: false,
        allowBase64: false,
      }),
      Table.configure({
        resizable: false,
      }),
      TableRow,
      TableHeader,
      TableCell,
      Placeholder.configure({
        placeholder,
      }),
    ],
    content: value || '',
    onUpdate: ({ editor: current }) => {
      const nextHtml = current.isEmpty ? '' : current.getHTML()
      onChange(nextHtml)
    },
    editorProps: {
      attributes: {
        role: 'textbox',
        'aria-label': '正文内容',
        class:
          'min-h-[460px] px-5 py-4 text-sm leading-7 focus:outline-none ' +
          '[&_h1]:mt-6 [&_h1]:mb-3 [&_h1]:text-2xl [&_h1]:font-bold [&_h1:first-child]:mt-0 ' +
          '[&_h2]:mt-5 [&_h2]:mb-2 [&_h2]:text-xl [&_h2]:font-semibold [&_h2:first-child]:mt-0 ' +
          '[&_h3]:mt-4 [&_h3]:mb-2 [&_h3]:text-lg [&_h3]:font-semibold [&_h3:first-child]:mt-0 ' +
          '[&_p]:my-2.5 [&_p.is-editor-empty:first-child::before]:pointer-events-none ' +
          '[&_p.is-editor-empty:first-child::before]:float-left [&_p.is-editor-empty:first-child::before]:h-0 ' +
          '[&_p.is-editor-empty:first-child::before]:text-muted-foreground [&_p.is-editor-empty:first-child::before]:content-[attr(data-placeholder)] ' +
          '[&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-6 ' +
          '[&_blockquote]:my-3 [&_blockquote]:border-l-4 [&_blockquote]:border-muted-foreground/30 [&_blockquote]:pl-4 [&_blockquote]:italic [&_blockquote]:text-muted-foreground ' +
          '[&_pre]:my-3 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:border [&_pre]:bg-muted/50 [&_pre]:p-3 [&_pre]:font-mono [&_pre]:text-xs ' +
          '[&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.875em] ' +
          '[&_pre_code]:bg-transparent [&_pre_code]:p-0 ' +
          '[&_a]:font-medium [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-4 ' +
          '[&_img]:my-3 [&_img]:max-h-[420px] [&_img]:max-w-full [&_img]:rounded-lg [&_img]:border ' +
          '[&_table]:my-3 [&_table]:w-full [&_table]:border-collapse [&_table]:border [&_table]:text-sm ' +
          '[&_th]:border [&_th]:bg-muted/60 [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:font-semibold ' +
          '[&_td]:border [&_td]:px-3 [&_td]:py-2 ' +
          '[&_hr]:my-5 [&_hr]:border-border',
      },
      handlePaste: (_view, event) => {
        const files = Array.from(event.clipboardData?.files ?? []).filter((f) =>
          f.type.startsWith('image/'),
        )
        if (files.length === 0) {
          return false
        }
        event.preventDefault()
        void handleImageFiles(files)
        return true
      },
      handleDrop: (_view, event) => {
        const files = Array.from(event.dataTransfer?.files ?? []).filter((f) =>
          f.type.startsWith('image/'),
        )
        if (files.length === 0) {
          return false
        }
        event.preventDefault()
        void handleImageFiles(files)
        return true
      },
    },
  })

  async function handleImageFiles(files: Array<File>) {
    if (disabled || !editor) {
      return
    }
    if (!canUploadMedia) {
      setUploadError('当前账号缺少媒体上传权限（cms:media），无法粘贴或拖拽上传图片。')
      return
    }
    setUploadError(null)
    setUploadingImage(true)
    try {
      for (const file of files) {
        const asset = await uploadMediaFile(file)
        editor
          .chain()
          .focus()
          .setImage({
            src: asset.url,
            alt: asset.alt ?? asset.filename,
          })
          .run()
      }
    } catch (error) {
      setUploadError(getErrorMessage(error, '图片上传失败'))
    } finally {
      setUploadingImage(false)
    }
  }

  useEffect(() => {
    if (!editor) {
      return
    }
    editor.setEditable(!disabled)
  }, [disabled, editor])

  useEffect(() => {
    if (!editor) {
      return
    }
    const currentHtml = editor.isEmpty ? '' : editor.getHTML()
    if (value !== currentHtml) {
      editor.commands.setContent(value || '', { emitUpdate: false })
    }
  }, [editor, value])

  useEffect(() => {
    if (!editor || !pendingInsertImage) {
      return
    }
    editor
      .chain()
      .focus()
      .setImage({
        src: pendingInsertImage.url,
        alt: pendingInsertImage.alt ?? '',
      })
      .run()
    onPendingImageConsumed?.()
  }, [editor, onPendingImageConsumed, pendingInsertImage])

  const plainTextStats = useMemo(() => {
    const plain = extractPlainTextFromHtml(value)
    return {
      chars: plain.length,
      minutes: Math.max(1, Math.ceil(plain.length / 400)),
    }
  }, [value])

  function openLinkEditor() {
    if (!editor) {
      return
    }
    const previousUrl = editor.getAttributes('link').href as string | undefined
    setLinkUrl(previousUrl ?? '')
    setLinkInputOpen((prev) => !prev)
  }

  function applyLink() {
    if (!editor) {
      return
    }
    const trimmed = linkUrl.trim()
    if (!trimmed) {
      editor.chain().focus().extendMarkRange('link').unsetLink().run()
      setLinkInputOpen(false)
      return
    }
    editor
      .chain()
      .focus()
      .extendMarkRange('link')
      .setLink({ href: trimmed })
      .run()
    setLinkInputOpen(false)
  }

  const isInCodeBlock = editor?.isActive('codeBlock') ?? false
  const isInTable = editor?.isActive('table') ?? false
  const currentCodeLanguage =
    (editor?.getAttributes('codeBlock').language as string | undefined) ||
    'plaintext'

  return (
    <div className="rounded-lg border bg-card">
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-1 border-b bg-muted/30 px-2.5 py-2 backdrop-blur-sm">
        <ToolbarButton
          label="撤销"
          disabled={disabled || !editor?.can().undo()}
          onClick={() => editor?.chain().focus().undo().run()}
        >
          <Undo2Icon className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="重做"
          disabled={disabled || !editor?.can().redo()}
          onClick={() => editor?.chain().focus().redo().run()}
        >
          <Redo2Icon className="size-4" />
        </ToolbarButton>

        <div className="mx-1 h-5 w-px bg-border" />

        <ToolbarButton
          label="一级标题"
          active={editor?.isActive('heading', { level: 1 }) ?? false}
          disabled={disabled}
          onClick={() =>
            editor?.chain().focus().toggleHeading({ level: 1 }).run()
          }
        >
          <Heading1Icon className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="二级标题"
          active={editor?.isActive('heading', { level: 2 }) ?? false}
          disabled={disabled}
          onClick={() =>
            editor?.chain().focus().toggleHeading({ level: 2 }).run()
          }
        >
          <Heading2Icon className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="三级标题"
          active={editor?.isActive('heading', { level: 3 }) ?? false}
          disabled={disabled}
          onClick={() =>
            editor?.chain().focus().toggleHeading({ level: 3 }).run()
          }
        >
          <Heading3Icon className="size-4" />
        </ToolbarButton>

        <div className="mx-1 h-5 w-px bg-border" />

        <ToolbarButton
          label="加粗"
          active={editor?.isActive('bold') ?? false}
          disabled={disabled}
          onClick={() => editor?.chain().focus().toggleBold().run()}
        >
          <BoldIcon className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="斜体"
          active={editor?.isActive('italic') ?? false}
          disabled={disabled}
          onClick={() => editor?.chain().focus().toggleItalic().run()}
        >
          <ItalicIcon className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="下划线"
          active={editor?.isActive('underline') ?? false}
          disabled={disabled}
          onClick={() => editor?.chain().focus().toggleUnderline().run()}
        >
          <UnderlineIcon className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="删除线"
          active={editor?.isActive('strike') ?? false}
          disabled={disabled}
          onClick={() => editor?.chain().focus().toggleStrike().run()}
        >
          <StrikethroughIcon className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="行内代码"
          active={editor?.isActive('code') ?? false}
          disabled={disabled}
          onClick={() => editor?.chain().focus().toggleCode().run()}
        >
          <CodeIcon className="size-4" />
        </ToolbarButton>

        <div className="mx-1 h-5 w-px bg-border" />

        <ToolbarButton
          label="无序列表"
          active={editor?.isActive('bulletList') ?? false}
          disabled={disabled}
          onClick={() => editor?.chain().focus().toggleBulletList().run()}
        >
          <ListIcon className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="有序列表"
          active={editor?.isActive('orderedList') ?? false}
          disabled={disabled}
          onClick={() => editor?.chain().focus().toggleOrderedList().run()}
        >
          <ListOrderedIcon className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="引用块"
          active={editor?.isActive('blockquote') ?? false}
          disabled={disabled}
          onClick={() => editor?.chain().focus().toggleBlockquote().run()}
        >
          <QuoteIcon className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="分割线"
          disabled={disabled}
          onClick={() => editor?.chain().focus().setHorizontalRule().run()}
        >
          <MinusIcon className="size-4" />
        </ToolbarButton>

        <div className="mx-1 h-5 w-px bg-border" />

        <ToolbarButton
          label="插入链接"
          active={linkInputOpen || (editor?.isActive('link') ?? false)}
          disabled={disabled}
          onClick={openLinkEditor}
        >
          <LinkIcon className="size-4" />
        </ToolbarButton>
        {editor?.isActive('link') ? (
          <ToolbarButton
            label="移除链接"
            disabled={disabled}
            onClick={() => editor.chain().focus().unsetLink().run()}
          >
            <UnlinkIcon className="size-4" />
          </ToolbarButton>
        ) : null}

        <ToolbarButton
          label="代码块"
          active={isInCodeBlock}
          disabled={disabled}
          onClick={() => editor?.chain().focus().toggleCodeBlock().run()}
        >
          <Code2Icon className="size-4" />
        </ToolbarButton>
        {isInCodeBlock ? (
          <Select
            value={currentCodeLanguage}
            onValueChange={(lang) => {
              if (!lang) return
              editor
                ?.chain()
                .focus()
                .updateAttributes('codeBlock', {
                  language: lang === 'plaintext' ? null : lang,
                })
                .run()
            }}
            items={CODE_LANGUAGE_ITEMS}
            disabled={disabled}
          >
            <SelectTrigger className="h-8 w-28 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CODE_LANGUAGE_ITEMS.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}

        <ToolbarButton
          label="插入表格"
          active={isInTable}
          disabled={disabled}
          onClick={() =>
            editor
              ?.chain()
              .focus()
              .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
              .run()
          }
        >
          <TableIcon className="size-4" />
        </ToolbarButton>
        {isInTable ? (
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 px-2 text-xs"
              disabled={disabled}
              onClick={() => editor?.chain().focus().addRowAfter().run()}
            >
              +行
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 px-2 text-xs"
              disabled={disabled}
              onClick={() => editor?.chain().focus().addColumnAfter().run()}
            >
              +列
            </Button>
            <ToolbarButton
              label="删除表格"
              disabled={disabled}
              onClick={() => editor?.chain().focus().deleteTable().run()}
            >
              <Trash2Icon className="size-4 text-destructive" />
            </ToolbarButton>
          </div>
        ) : null}

        {onRequestMediaPicker ? (
          <ToolbarButton
            label="插入图片"
            disabled={disabled}
            onClick={onRequestMediaPicker}
          >
            <ImageIcon className="size-4" />
          </ToolbarButton>
        ) : null}
      </div>

      {linkInputOpen ? (
        <div className="flex items-center gap-2 border-b bg-muted/20 px-3 py-2">
          <Input
            value={linkUrl}
            onChange={(event) => setLinkUrl(event.target.value)}
            placeholder="输入链接地址（如 https://example.com）..."
            className="h-8 text-sm"
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                applyLink()
              }
            }}
          />
          <Button type="button" size="sm" className="h-8" onClick={applyLink}>
            确定
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8"
            onClick={() => setLinkInputOpen(false)}
          >
            取消
          </Button>
        </div>
      ) : null}

      {uploadError ? (
        <div className="px-3 pt-2">
          <Alert variant="destructive">
            <AlertDescription>{uploadError}</AlertDescription>
          </Alert>
        </div>
      ) : null}

      {editor ? (
        <BubbleMenu
          editor={editor}
          shouldShow={({ editor: current, state }) =>
            !disabled &&
            !state.selection.empty &&
            !current.isActive('codeBlock') &&
            !current.isActive('image')
          }
        >
          <div className="flex items-center gap-0.5 rounded-lg border bg-popover p-1 shadow-md">
            <ToolbarButton
              label="气泡加粗"
              active={editor.isActive('bold')}
              onClick={() => editor.chain().focus().toggleBold().run()}
            >
              <BoldIcon className="size-3.5" />
            </ToolbarButton>
            <ToolbarButton
              label="气泡斜体"
              active={editor.isActive('italic')}
              onClick={() => editor.chain().focus().toggleItalic().run()}
            >
              <ItalicIcon className="size-3.5" />
            </ToolbarButton>
            <ToolbarButton
              label="气泡下划线"
              active={editor.isActive('underline')}
              onClick={() => editor.chain().focus().toggleUnderline().run()}
            >
              <UnderlineIcon className="size-3.5" />
            </ToolbarButton>
            <ToolbarButton
              label="气泡删除线"
              active={editor.isActive('strike')}
              onClick={() => editor.chain().focus().toggleStrike().run()}
            >
              <StrikethroughIcon className="size-3.5" />
            </ToolbarButton>
            <ToolbarButton
              label="气泡行内代码"
              active={editor.isActive('code')}
              onClick={() => editor.chain().focus().toggleCode().run()}
            >
              <CodeIcon className="size-3.5" />
            </ToolbarButton>
            <ToolbarButton
              label="气泡链接"
              active={editor.isActive('link')}
              onClick={openLinkEditor}
            >
              <LinkIcon className="size-3.5" />
            </ToolbarButton>
          </div>
        </BubbleMenu>
      ) : null}

      <div
        className={cn(
          'min-h-[460px]',
          disabled && 'pointer-events-none opacity-70',
        )}
      >
        <EditorContent editor={editor} />
      </div>

      <div className="flex items-center justify-between border-t bg-muted/20 px-4 py-2 text-xs text-muted-foreground">
        <div>
          {uploadingImage ? (
            <span className="inline-flex items-center gap-1.5 text-foreground">
              <Loader2Icon className="size-3.5 animate-spin" />
              正在上传图片到媒体库...
            </span>
          ) : (
            <span>支持直接粘贴或拖拽图片上传</span>
          )}
        </div>
        <div>
          约 {plainTextStats.chars} 字 · 预计阅读 {plainTextStats.minutes} 分钟
        </div>
      </div>
    </div>
  )
}
