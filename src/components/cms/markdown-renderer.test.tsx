import { render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { MarkdownRenderer } from '#/components/cms/markdown-renderer'

describe('MarkdownRenderer', () => {
  it('renders GFM elements safely without executing raw HTML or javascript: links', () => {
    const markdown = [
      '# Main Heading',
      '',
      'Paragraph with **bold**, *italic*, ~~strike~~, `inline()`, and [safe](https://example.com) plus [bad](javascript:alert(1)).',
      '',
      '<script>window.__xss = true</script>',
      '<img src="x" onerror="alert(1)" />',
      '',
      '| Col A | Col B |',
      '| --- | --- |',
      '| Cell 1 | Cell 2 |',
      '',
      '- [x] Done task',
      '- [ ] Pending task',
    ].join('\n')

    const { container } = render(<MarkdownRenderer content={markdown} />)

    expect(
      screen.getByRole('heading', { level: 1, name: 'Main Heading' }),
    ).toBeInTheDocument()
    expect(screen.getByText('bold').tagName).toBe('STRONG')
    expect(screen.getByText('italic').tagName).toBe('EM')
    expect(screen.getByText('strike').tagName).toBe('DEL')
    expect(screen.getByText('inline()').tagName).toBe('CODE')

    const safeLink = screen.getByRole('link', { name: 'safe' })
    expect(safeLink).toHaveAttribute('href', 'https://example.com')

    const badLink = screen.queryByRole('link', { name: 'bad' })
    if (badLink) {
      expect(badLink.getAttribute('href')).not.toContain('javascript:')
    } else {
      expect(screen.getByText('bad')).toBeInTheDocument()
    }

    expect(container.querySelector('script')).toBeNull()
    expect(container.querySelector('img[onerror]')).toBeNull()
    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(screen.getByText('Cell 1')).toBeInTheDocument()
    expect(screen.getByText('Done task')).toBeInTheDocument()
  })

  it('highlights fenced code blocks using Shiki', async () => {
    const markdown = ['```ts', 'const answer: number = 42', '```'].join('\n')

    const { container } = render(<MarkdownRenderer content={markdown} />)

    expect(screen.getByText(/const/)).toBeInTheDocument()
    await waitFor(() => {
      expect(container.querySelector('pre code span')).not.toBeNull()
    })
  })
})
