import { Fragment, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { marked } from 'marked'
import type { Token, Tokens } from 'marked'

import { highlightCode } from '#/lib/highlighter'
import { cn } from '#/lib/utils'

function isSafeUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl) {
    return false
  }
  const trimmed = rawUrl.trim()
  if (
    trimmed.startsWith('/') ||
    trimmed.startsWith('#') ||
    trimmed.startsWith('./') ||
    trimmed.startsWith('../')
  ) {
    return true
  }
  try {
    const parsed = new URL(trimmed, 'https://example.invalid')
    return (
      parsed.protocol === 'http:' ||
      parsed.protocol === 'https:' ||
      parsed.protocol === 'mailto:'
    )
  } catch {
    return false
  }
}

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

function renderInlineTokens(
  tokens: Array<Token> | undefined,
  keyPrefix: string,
): ReactNode {
  if (!tokens || tokens.length === 0) {
    return null
  }

  return tokens.map((token, index) => {
    const key = `${keyPrefix}-${index}`
    switch (token.type) {
      case 'text': {
        const textToken = token as Tokens.Text
        if (textToken.tokens && textToken.tokens.length > 0) {
          return (
            <Fragment key={key}>
              {renderInlineTokens(textToken.tokens, key)}
            </Fragment>
          )
        }
        return <Fragment key={key}>{textToken.text}</Fragment>
      }
      case 'escape':
        return <Fragment key={key}>{(token as Tokens.Escape).text}</Fragment>
      case 'strong':
        return (
          <strong key={key} className="font-semibold">
            {renderInlineTokens((token as Tokens.Strong).tokens, key)}
          </strong>
        )
      case 'em':
        return (
          <em key={key} className="italic">
            {renderInlineTokens((token as Tokens.Em).tokens, key)}
          </em>
        )
      case 'del':
        return (
          <del key={key} className="line-through">
            {renderInlineTokens((token as Tokens.Del).tokens, key)}
          </del>
        )
      case 'codespan':
        return (
          <code
            key={key}
            className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.875em]"
          >
            {(token as Tokens.Codespan).text}
          </code>
        )
      case 'br':
        return <br key={key} />
      case 'link': {
        const linkToken = token as Tokens.Link
        const children = renderInlineTokens(linkToken.tokens, key)
        if (!isSafeUrl(linkToken.href)) {
          return <span key={key}>{children}</span>
        }
        const isExternal =
          linkToken.href.startsWith('http://') ||
          linkToken.href.startsWith('https://')
        return (
          <a
            key={key}
            href={linkToken.href}
            title={linkToken.title ?? undefined}
            target={isExternal ? '_blank' : undefined}
            rel={isExternal ? 'noopener noreferrer' : undefined}
            className="font-medium text-primary underline underline-offset-4 hover:opacity-80"
          >
            {children}
          </a>
        )
      }
      case 'image': {
        const imageToken = token as Tokens.Image
        if (!isSafeUrl(imageToken.href)) {
          return <span key={key}>{imageToken.text}</span>
        }
        return (
          <img
            key={key}
            src={imageToken.href}
            alt={imageToken.text}
            title={imageToken.title ?? undefined}
            className="my-4 max-h-[480px] rounded-lg border object-contain"
          />
        )
      }
      case 'html':
        return <Fragment key={key}>{(token as Tokens.HTML).raw}</Fragment>
      default:
        return <Fragment key={key}>{token.raw}</Fragment>
    }
  })
}

function renderHeading(token: Tokens.Heading, key: string): ReactNode {
  const children = renderInlineTokens(token.tokens, key)
  switch (token.depth) {
    case 1:
      return (
        <h1 key={key} className="mt-6 mb-4 text-3xl font-bold tracking-tight">
          {children}
        </h1>
      )
    case 2:
      return (
        <h2
          key={key}
          className="mt-6 mb-3 border-b pb-2 text-2xl font-semibold tracking-tight"
        >
          {children}
        </h2>
      )
    case 3:
      return (
        <h3 key={key} className="mt-5 mb-2 text-xl font-semibold">
          {children}
        </h3>
      )
    case 4:
      return (
        <h4 key={key} className="mt-4 mb-2 text-lg font-semibold">
          {children}
        </h4>
      )
    case 5:
      return (
        <h5 key={key} className="mt-4 mb-1 text-base font-semibold">
          {children}
        </h5>
      )
    default:
      return (
        <h6
          key={key}
          className="mt-4 mb-1 text-sm font-semibold text-muted-foreground"
        >
          {children}
        </h6>
      )
  }
}

function renderBlockTokens(
  tokens: Array<Token>,
  keyPrefix: string,
): ReactNode {
  return tokens.map((token, index) => {
    const key = `${keyPrefix}-${index}`
    switch (token.type) {
      case 'space':
        return null
      case 'heading':
        return renderHeading(token as Tokens.Heading, key)
      case 'paragraph':
        return (
          <p key={key} className="my-3 leading-7">
            {renderInlineTokens((token as Tokens.Paragraph).tokens, key)}
          </p>
        )
      case 'text': {
        const textToken = token as Tokens.Text
        if (textToken.tokens && textToken.tokens.length > 0) {
          return (
            <span key={key}>{renderInlineTokens(textToken.tokens, key)}</span>
          )
        }
        return <span key={key}>{textToken.text}</span>
      }
      case 'blockquote':
        return (
          <blockquote
            key={key}
            className="my-4 border-l-4 border-border pl-4 text-muted-foreground italic"
          >
            {renderBlockTokens((token as Tokens.Blockquote).tokens, key)}
          </blockquote>
        )
      case 'code': {
        const codeToken = token as Tokens.Code
        return (
          <ShikiCodeBlock
            key={key}
            code={codeToken.text}
            lang={codeToken.lang}
          />
        )
      }
      case 'list': {
        const listToken = token as Tokens.List
        const ListTag = listToken.ordered ? 'ol' : 'ul'
        return (
          <ListTag
            key={key}
            start={listToken.ordered && typeof listToken.start === 'number' ? listToken.start : undefined}
            className={cn(
              'my-3 space-y-1.5 pl-6',
              listToken.ordered ? 'list-decimal' : 'list-disc',
            )}
          >
            {listToken.items.map((item, itemIndex) => {
              const itemKey = `${key}-item-${itemIndex}`
              return (
                <li key={itemKey} className="leading-7">
                  {item.task ? (
                    <input
                      type="checkbox"
                      checked={Boolean(item.checked)}
                      readOnly
                      className="mr-2 align-middle"
                    />
                  ) : null}
                  {renderBlockTokens(item.tokens, itemKey)}
                </li>
              )
            })}
          </ListTag>
        )
      }
      case 'table': {
        const tableToken = token as Tokens.Table
        return (
          <div key={key} className="my-4 overflow-x-auto">
            <table className="w-full border-collapse border text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  {tableToken.header.map((cell, cellIndex) => (
                    <th
                      key={`${key}-th-${cellIndex}`}
                      style={{ textAlign: tableToken.align[cellIndex] ?? undefined }}
                      className="border px-3 py-2 font-semibold"
                    >
                      {renderInlineTokens(cell.tokens, `${key}-th-${cellIndex}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tableToken.rows.map((row, rowIndex) => (
                  <tr key={`${key}-tr-${rowIndex}`} className="border-b">
                    {row.map((cell, cellIndex) => (
                      <td
                        key={`${key}-td-${rowIndex}-${cellIndex}`}
                        style={{
                          textAlign: tableToken.align[cellIndex] ?? undefined,
                        }}
                        className="border px-3 py-2"
                      >
                        {renderInlineTokens(
                          cell.tokens,
                          `${key}-td-${rowIndex}-${cellIndex}`,
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      }
      case 'hr':
        return <hr key={key} className="my-6 border-border" />
      case 'html':
        return (
          <pre
            key={key}
            className="my-2 overflow-x-auto rounded bg-muted/40 p-2 font-mono text-xs text-muted-foreground"
          >
            {(token as Tokens.HTML).raw}
          </pre>
        )
      default:
        return (
          <p key={key} className="my-3 leading-7">
            {token.raw}
          </p>
        )
    }
  })
}

export interface MarkdownRendererProps {
  content: string
  className?: string
  emptyPlaceholder?: string
}

export function MarkdownRenderer({
  content,
  className,
  emptyPlaceholder = '暂无内容',
}: MarkdownRendererProps) {
  const tokens = useMemo(() => {
    if (!content.trim()) {
      return []
    }
    return marked.lexer(content, { gfm: true, breaks: false })
  }, [content])

  if (tokens.length === 0) {
    return (
      <p className={cn('text-sm text-muted-foreground', className)}>
        {emptyPlaceholder}
      </p>
    )
  }

  return (
    <div className={cn('text-sm text-foreground', className)}>
      {renderBlockTokens(tokens, 'md')}
    </div>
  )
}
