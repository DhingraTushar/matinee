import { describe, expect, it } from 'vitest'
import { readAuthLink } from './authlink.js'

const base = 'https://example.test/matinee/'

describe('readAuthLink', () => {
  it('spots a password reset', () => {
    expect(readAuthLink(`${base}#access_token=a&refresh_token=b&type=recovery`)).toEqual({ recovery: true, problem: '' })
  })
  it('explains expired links, wherever the error is put', () => {
    expect(readAuthLink(`${base}#error=access_denied&error_code=otp_expired`).problem).toMatch(/expired/)
    expect(readAuthLink(`${base}?error=access_denied&error_code=otp_expired`).problem).toMatch(/expired/)
  })
  it('explains old-style links', () => {
    expect(readAuthLink(`${base}?code=abc`).problem).toMatch(/out of date/)
  })
  it('ignores normal pages', () => {
    for (const h of ['', '#/films/search?q=code', '#/u/alice/films?item=film:wd:Q1']) {
      expect(readAuthLink(base + h)).toEqual({ recovery: false, problem: '' })
    }
  })
})
