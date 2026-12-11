import { Fragment, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { parseDocument } from 'htmlparser2'

import { sanitizeCmsHtml } from '#/lib/cms-html'
import { highlightCode } from '#/lib/highlighter'
import { cn } from '#/lib/utils'

type HtmlNode = ReturnType<typeof parseDocument>['children'][number]
type HtmlElement = HtmlNode & {
  name: string
  attribs?: Record<string, string | undefined>
  children: Array<HtmlNode>
}
type HtmlText = HtmlNode & { data: string }

function ShikiCodeBlock({
  code,
  lang,
}: {
  code: string
  lang?: string
}) {
  const [highlightedLines, setHighlightedLines] = useState<Array<
    Array<ReactNode>
  > | null>(null)

  useEffect(() => {
    const normalizedLang = lang?.trim()
    if (!normalizedLang) {
      setHighlightedLines(null)
      return
    }
    let cancelled = false
    highlightCode(code, normalizedLang)
      .then((lines) => {
        if (!cancelled) {
          setHighlightedLines(lines)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setHighlightedLines(null)
        }
      })

    return () => {
      cancelled = true
    }
  }, [code, lang])

  return (
    <div className="my-4 overflow-x-auto rounded-lg border bg-muted/40">
      {lang ? (
        <div className="border-b px-3 py-1 text-xs font-medium text-muted-foreground">
          {lang}
        </div>
      ) : null}
      <pre className="p-4 text-sm leading-relaxed">
        <code>
          {highlightedLines
            ? highlightedLines.map((line, index) => (
                <Fragment key={index}>
                  {line}
                  {index < highlightedLines.length - 1 ? '\n' : null}
                </Fragment>
              ))
            : code}
        </code>
      </pre>
    </div>
  )
}

function getTextContent(node: HtmlNode): string {
  if (node.type === 'text') {
    return (node as HtmlText).data
  }
  if ('children' in node && Array.isArray(node.children)) {
    return node.children.map((child) => getTextContent(child)).join('')
  }
  return ''
}

function extractCodeLanguage(className: string | undefined): string | undefined {
  if (!className) {
    return undefined
  }
  const match = className.match(/\blanguage-([a-zA-Z0-9_-]+)/)
  return match?.[1]
}

function renderChildNodes(
  nodes: Array<HtmlNode>,
  keyPrefix: string,
): Array<ReactNode> {
  return nodes.map((node, index) =>
    renderNode(node, `${keyPrefix}-${index}`),
  )
}

function renderNode(node: HtmlNode, key: string): ReactNode {
  if (node.type === 'text') {
    return <Fragment key={key}>{(node as HtmlText).data}</Fragment>
  }

  if (node.type !== 'tag') {
    return null
  }

  const element = node as HtmlElement
  const tag = element.name.toLowerCase()
  const attribs = element.attribs ?? {}
  const children = renderChildNodes(element.children, key)

  switch (tag) {
    case 'h1':
      return (
        <h1
          key={key}
          className="mt-8 mb-4 text-3xl font-bold tracking-tight first:mt-0"
        >
          {children}
        </h1>
      )
    case 'h2':
      return (
        <h2
          key={key}
          className="mt-7 mb-3 text-2xl font-semibold tracking-tight first:mt-0"
        >
          {children}
        </h2>
      )
    case 'h3':
      return (
        <h3
          key={key}
          className="mt-6 mb-2 text-xl font-semibold tracking-tight first:mt-0"
        >
          {children}
        </h3>
      )
    case 'h4':
    case 'h5':
    case 'h6':
      return (
        <h4
          key={key}
          className="mt-5 mb-2 text-lg font-semibold tracking-tight first:mt-0"
        >
          {children}
        </h4>
      )
    case 'p':
      return (
        <p key={key} className="my-3 leading-7">
          {children}
        </p>
      )
    case 'br':
      return <br key={key} />
    case 'hr':
      return <hr key={key} className="my-6 border-border" />
    case 'strong':
    case 'b':
      return (
        <strong key={key} className="font-semibold">
          {children}
        </strong>
      )
    case 'em':
    case 'i':
      return (
        <em key={key} className="italic">
          {children}
        </em>
      )
    case 'u':
      return (
        <u key={key} className="underline underline-offset-4">
          {children}
        </u>
      )
    case 's':
    case 'del':
      return (
        <del key={key} className="line-through">
          {children}
        </del>
      )
    case 'code':
      return (
        <code
          key={key}
          className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.875em]"
        >
          {children}
        </code>
      )
    case 'pre': {
      const codeChild = element.children.find(
        (child): child is HtmlElement =>
          child.type === 'tag' &&
          (child as HtmlElement).name.toLowerCase() === 'code',
      )
      const codeText = codeChild
        ? getTextContent(codeChild)
        : getTextContent(element)
      const lang =
        attribs['data-language'] ??
        extractCodeLanguage(codeChild?.attribs?.class) ??
        extractCodeLanguage(attribs.class)
      return <ShikiCodeBlock key={key} code={codeText} lang={lang} />
    }
    case 'blockquote':
      return (
        <blockquote
          key={key}
          className="my-4 border-l-4 border-muted-foreground/30 pl-4 italic text-muted-foreground"
        >
          {children}
        </blockquote>
      )
    case 'ul':
      return (
        <ul key={key} className="my-3 list-disc space-y-1 pl-6">
          {children}
        </ul>
      )
    case 'ol':
      return (
        <ol key={key} className="my-3 list-decimal space-y-1 pl-6">
          {children}
        </ol>
      )
    case 'li':
      return (
        <li key={key} className="leading-7">
          {children}
        </li>
      )
    case 'a':
      return (
        <a
          key={key}
          href={attribs.href}
          target={attribs.target}
          rel={attribs.target === '_blank' ? 'noopener noreferrer' : attribs.rel}
          title={attribs.title}
          className="font-medium text-primary underline underline-offset-4 hover:opacity-80"
        >
          {children}
        </a>
      )
    case 'img':
      return (
        <img
          key={key}
          src={attribs.src}
          alt={attribs.alt ?? ''}
          title={attribs.title}
          className="my-4 max-w-full rounded-lg border"
        />
      )
    case 'table':
      return (
        <div key={key} className="my-4 overflow-x-auto">
          <table className="w-full border-collapse border text-sm">
            {children}
          </table>
        </div>
      )
    case 'thead':
      return (
        <thead key={key} className="bg-muted/60">
          {children}
        </thead>
      )
    case 'tbody':
      return <tbody key={key}>{children}</tbody>
    case 'tr':
      return (
        <tr key={key} className="border-b">
          {children}
        </tr>
      )
    case 'th':
      return (
        <th
          key={key}
          colSpan={attribs.colspan ? Number(attribs.colspan) : undefined}
          rowSpan={attribs.rowspan ? Number(attribs.rowspan) : undefined}
          className="border px-3 py-2 text-left font-semibold"
        >
          {children}
        </th>
      )
    case 'td':
      return (
        <td
          key={key}
          colSpan={attribs.colspan ? Number(attribs.colspan) : undefined}
          rowSpan={attribs.rowspan ? Number(attribs.rowspan) : undefined}
          className="border px-3 py-2"
        >
          {children}
        </td>
      )
    case 'span':
      return <span key={key}>{children}</span>
    case 'div':
      return <div key={key}>{children}</div>
    default:
      return <Fragment key={key}>{children}</Fragment>
  }
}

export interface ContentRendererProps {
  content: string
  className?: string
  emptyFallback?: ReactNode
}

export function ContentRenderer({
  content,
  className,
  emptyFallback = null,
}: ContentRendererProps) {
  const sanitized = useMemo(() => sanitizeCmsHtml(content), [content])
  const nodes = useMemo(() => {
    if (!sanitized.trim()) {
      return []
    }
    return parseDocument(sanitized).children
  }, [sanitized])

  if (nodes.length === 0) {
    return <>{emptyFallback}</>
  }

  return (
    <div className={cn('cms-content text-foreground', className)}>
      {renderChildNodes(nodes, 'cms')}
    </div>
  )
}
