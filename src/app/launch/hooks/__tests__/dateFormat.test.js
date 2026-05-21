import { describe, it, expect } from 'vitest'
import {
  dateFormatLocal,
  dateFormatLocalWithoutZone,
  dateFormatUTC,
  dateFormatMid,
} from '../dateFormat'

const fixedUTC = Date.UTC(2025, 5, 15, 12, 34, 56)

describe('dateFormat', () => {
  it('dateFormatUTC 输出 UTC 时间', () => {
    expect(dateFormatUTC(fixedUTC)).toBe('2025-06-15 12:34:56')
  })

  it('dateFormatLocalWithoutZone 不含时区', () => {
    const out = dateFormatLocalWithoutZone(fixedUTC)
    expect(out).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/)
  })

  it('dateFormatLocal 带时区括号', () => {
    const out = dateFormatLocal(fixedUTC)
    expect(out).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} \([+-]\d{2}:\d{2}\)$/)
  })

  it('dateFormatMid 返回 ISO-like 中间格式', () => {
    const out = dateFormatMid(fixedUTC)
    expect(out).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/)
  })
})
