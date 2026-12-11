import { render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { ContentRenderer } from '#/components/cms/content-renderer'

describe('ContentRenderer', () => {
  it('renders headings, formatting, tables, images, and code blocks with Shiki', async () => {
    const html = [
      '<h2>Hello CMS</h2>',
      '<p>This has <strong>bold</strong>, <u>underline</u>, and <a href="https://example.com" target="_blank">a link</a>.</p>',
      '<pre><code class="language-ts">const x = 1</code></pre>',
      '<table><thead><tr><th>Col</th></tr></thead><tbody><tr><td>Val</td></tr></tbody></table>',
      '<img src="/api/files/cms/demo.png" alt="Demo" />',
    ].join('')

    const { container } = render(<ContentRenderer content={html} />)

    expect(
      screen.getByRole('heading', { level: 2, name: 'Hello CMS' }),
    ).toBeInTheDocument()
    expect(screen.getByText('bold').tagName).toBe('STRONG')
    expect(screen.getByText('underline').tagName).toBe('U')
    expect(screen.getByRole('link', { name: 'a link' })).toHaveAttribute(
      'rel',
      'noopener noreferrer',
    )
    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Demo' })).toHaveAttribute(
      'src',
      '/api/files/cms/demo.png',
    )

    await waitFor(() => {
      expect(container.querySelector('pre code')).toHaveTextContent(
        'const x = 1',
      )
    })
  })

  it('strips unsafe scripts, event handlers, and javascript: URLs', () => {
    const dirtyHtml = [
      '<p>Safe text</p>',
      '<script>window.__xss = true</script>',
      '<img src="https://example.com/a.png" onerror="alert(1)" alt="Pic" />',
      '<a href="javascript:alert(1)">Bad Link</a>',
    ].join('')

    const { container } = render(<ContentRenderer content={dirtyHtml} />)

    expect(screen.getByText('Safe text')).toBeInTheDocument()
    expect(container.querySelector('script')).toBeNull()
    expect(screen.getByRole('img', { name: 'Pic' })).not.toHaveAttribute(
      'onerror',
    )
    const link = screen.getByText('Bad Link').closest('a')
    expect(link).not.toHaveAttribute('href')
  })
})
