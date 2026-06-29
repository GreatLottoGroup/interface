import { describe, it, expect } from 'vitest'
import { dateFormatLocalWithoutZone } from '../dateFormat'

const fixedUTC = Date.UTC(2025, 5, 15, 12, 34, 56)

describe('dateFormat', () => {
  it('dateFormatLocalWithoutZone 不含时区', () => {
    const out = dateFormatLocalWithoutZone(fixedUTC)
    expect(out).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/)
  })
})
