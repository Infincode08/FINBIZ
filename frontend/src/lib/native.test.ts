import { expect, test, vi } from 'vitest'
import { phrase, spoken } from './native'

test('amounts are read as words and lines as sentences', () => {
  expect(spoken('ABC ने 2 बार में ₹1,23,456 की ख़रीदारी की है। उधार -₹50.50 है।', 'hi')).toBe('ABC ने 2 बार में 123456 रुपये की ख़रीदारी की है। उधार माइनस 50.50 रुपये है।')
  expect(spoken('1,200 का 18%', 'hi')).toBe('1200 का 18%')
  expect(spoken('Sales ₹2,000.\nNo udhaar.', 'en')).toBe('Sales 2000 rupees. No udhaar.')
})

test('a spoken phrase ends by a pause, by silence or by Send, with the final guesses when they come', () => {
  vi.useFakeTimers()
  const start = () => { const done = vi.fn(), mic = vi.fn(), p = phrase(done, () => {}, mic); return { done, mic, p } }
  const a = start(); a.p.heard(['aaj']); vi.advanceTimersByTime(2000); a.p.heard(['aaj ki bikri']); vi.advanceTimersByTime(2100); expect(a.mic).not.toHaveBeenCalled()
  vi.advanceTimersByTime(200); expect(a.mic).toHaveBeenCalledOnce(); a.p.heard(['aaj ki bikri', 'aaj ki bakri']); expect(a.done).toHaveBeenCalledWith(['aaj ki bikri', 'aaj ki bakri'])
  const b = start(); vi.advanceTimersByTime(8000 + 1500); expect(b.done).toHaveBeenCalledWith([]) // Android may report nothing at all
  const c = start(); c.p.heard(['stock']); c.p.close(); expect(c.mic).toHaveBeenCalledOnce(); vi.advanceTimersByTime(1500); expect(c.done).toHaveBeenCalledWith(['stock'])
  const d = start(); d.p.heard(['haan yaar']); d.p.drop(); expect(d.mic).toHaveBeenCalledOnce(); expect(d.done).toHaveBeenCalledWith([]); d.p.heard(['haan yaar', 'x']); expect(d.done).toHaveBeenCalledOnce() // muted
  vi.useRealTimers()
})
