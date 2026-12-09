import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { Button } from '#/components/ui/button'

describe('Button', () => {
  it('renders label and handles click events', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()

    render(<Button onClick={onClick}>Save</Button>)
    const button = screen.getByRole('button', { name: 'Save' })

    expect(button).toHaveAttribute('data-slot', 'button')
    await user.click(button)
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('applies variant and size classes and respects disabled state', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()

    render(
      <Button variant="destructive" size="sm" disabled onClick={onClick}>
        Delete
      </Button>,
    )

    const button = screen.getByRole('button', { name: 'Delete' })
    expect(button).toBeDisabled()
    expect(button.className).toContain('text-destructive')
    expect(button.className).toContain('h-7')

    await user.click(button)
    expect(onClick).not.toHaveBeenCalled()
  })
})
