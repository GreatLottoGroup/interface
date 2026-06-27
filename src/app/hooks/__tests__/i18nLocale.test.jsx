import { StrictMode } from 'react'
import { describe, it, expect, beforeEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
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

  // 回归：StrictMode 下 mount→unmount→remount 后，异步切换仍必须把 messages 落地。
  // 旧 bug：mountedRef 只在 cleanup 置 false、从不在 (re)mount 置 true，StrictMode 双调用后
  // 永久为 false，dynamic import 解析出正确 messages 却被 !mountedRef 守卫挡掉 setMessages，
  // 表现为「<html lang> 变了但界面文案仍是英文」。
  it('StrictMode 下切到非 EN locale 后 messages 真正更新（mountedRef 回归）', async () => {
    const { result } = renderHook(() => useI18nLocale(), { wrapper: StrictMode })
    // 初始为 EN：Setting.select-language 应是英文
    expect(result.current.messages?.Setting?.['select-language']).toBe('Select language')

    act(() => {
      result.current.switchLocale('zh-CN')
    })
    expect(result.current.locale).toBe('zh-CN')

    // 异步 import 解析后，messages 必须切到中文（不再卡在英文）
    await waitFor(() => {
      expect(result.current.messages?.Setting?.['select-language']).toBe('选择语言')
    })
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
