import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Notice } from '../../api/types'
import { ActivityFeed } from './ActivityFeed'

const notice = (n: number): Notice => ({
  at: `2026-11-27T09:00:${String(n).padStart(2, '0')}Z`,
  kind: 'run_failed',
  message: `failure number ${n}`,
})

describe('ActivityFeed', () => {
  it('keeps existing rows in place when the oldest notice drops off', () => {
    const first = Array.from({ length: 20 }, (_, i) => notice(i))
    const { rerender } = render(<ActivityFeed notices={first} />)
    const kept = screen.getByText(/failure number 10$/).closest('li')
    rerender(<ActivityFeed notices={[...first.slice(1), notice(20)]} />)
    expect(screen.getByText(/failure number 10$/).closest('li')).toBe(kept)
    expect(screen.queryByText(/failure number 0$/)).toBeNull()
  })

  it('shows two identical notices without clashing keys', () => {
    render(<ActivityFeed notices={[notice(1), notice(1)]} />)
    expect(screen.getAllByText(/failure number 1$/)).toHaveLength(2)
  })
})
