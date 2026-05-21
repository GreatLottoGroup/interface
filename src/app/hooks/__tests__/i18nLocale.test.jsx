import { describe, it, expect, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useI18nLocale, locales } from '../i18nLocale'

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

  it('switchLocale 对未知 locale 不切换 messages 但仍记录 locale state', () => {
    const { result } = renderHook(() => useI18nLocale())
    act(() => {
      result.current.switchLocale('xx-XX')
    })
    expect(result.current.locale).toBe('xx-XX')
  })

  it('locales 表暴露 7 种语言', () => {
    expect(Object.keys(locales).sort()).toEqual(
      ['en', 'es', 'fr', 'ja', 'pt', 'zh-CN', 'zh-HK'].sort(),
    )
  })
})
