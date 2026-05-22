import { describe, it, expect, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useI18nLocale, locales, deepMergeMessages } from '../i18nLocale'

describe('useI18nLocale', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('默认 locale 为 en', () => {
    const { result } = renderHook(() => useI18nLocale())
    expect(result.current.locale).toBe('en')
    expect(result.current.messages).toBeDefined()
  })

  it('switchLocale 持久化到 localStorage', () => {
    const { result } = renderHook(() => useI18nLocale())
    act(() => {
      result.current.switchLocale('zh-CN')
    })
    expect(result.current.locale).toBe('zh-CN')
    expect(localStorage.getItem('global-locale')).toBe('zh-CN')
  })

  it('switchLocale 对未知 locale 直接拒绝 — 不动 state、不写 localStorage（m10 修复）', () => {
    const { result } = renderHook(() => useI18nLocale())
    act(() => {
      result.current.switchLocale('xx-XX')
    })
    expect(result.current.locale).toBe('en')
    expect(localStorage.getItem('global-locale')).toBeNull()
  })

  it('locales 表暴露 7 种语言', () => {
    expect(Object.keys(locales).sort()).toEqual(
      ['en', 'es', 'fr', 'ja', 'pt', 'zh-CN', 'zh-HK'].sort(),
    )
  })
})

describe('deepMergeMessages — EN fallback for partially-translated locales', () => {
  it('keeps base values when override is missing keys', () => {
    const base = { a: 'A', b: 'B', c: 'C' }
    const override = { b: 'B-zh' }
    expect(deepMergeMessages(base, override)).toEqual({ a: 'A', b: 'B-zh', c: 'C' })
  })

  it('recursively merges nested objects', () => {
    const base = { hero: { title: 'EN-title', cta: 'EN-cta' }, footer: { msg: 'EN-msg' } }
    const override = { hero: { title: 'ZH-title' } }
    expect(deepMergeMessages(base, override)).toEqual({
      hero: { title: 'ZH-title', cta: 'EN-cta' },
      footer: { msg: 'EN-msg' },
    })
  })

  it('does not deep-merge arrays — override replaces wholesale', () => {
    const base = { bullets: ['a', 'b', 'c'] }
    const override = { bullets: ['x'] }
    expect(deepMergeMessages(base, override)).toEqual({ bullets: ['x'] })
  })

  it('returns base unchanged when override is null/undefined/non-object', () => {
    const base = { a: 1 }
    expect(deepMergeMessages(base, null)).toEqual(base)
    expect(deepMergeMessages(base, undefined)).toEqual(base)
    expect(deepMergeMessages(base, 'string')).toEqual(base)
  })

  it('returns override when base is missing or non-object', () => {
    const override = { a: 1 }
    expect(deepMergeMessages(null, override)).toEqual(override)
    expect(deepMergeMessages(undefined, override)).toEqual(override)
  })

  it('does not mutate inputs', () => {
    const base = { hero: { title: 'EN' } }
    const override = { hero: { title: 'ZH' } }
    const baseCopy = JSON.parse(JSON.stringify(base))
    const overCopy = JSON.parse(JSON.stringify(override))
    deepMergeMessages(base, override)
    expect(base).toEqual(baseCopy)
    expect(override).toEqual(overCopy)
  })
})
