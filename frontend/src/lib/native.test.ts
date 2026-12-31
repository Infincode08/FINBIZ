import { expect, test, vi } from 'vitest'
import { spoken, turns, withoutEcho } from './native'

test('amounts are read as words and lines as sentences', () => {
  expect(spoken('ABC ने 2 बार में ₹1,23,456 की ख़रीदारी की है। उधार -₹50.50 है।', 'hi')).toBe(
    'ABC ने 2 बार में 123456 रुपये की ख़रीदारी की है। उधार माइनस 50.50 रुपये है।',
  )
  expect(spoken('1,200 का 18%', 'hi')).toBe('1200 का 18%')
  expect(spoken('Sales ₹2,000.\nNo udhaar.', 'en')).toBe('Sales 2000 rupees. No udhaar.')
})

test('the assistant does not hear itself, and hears the person over itself', () => {
  const said = 'आज की बिक्री 12500 रुपये हुई। 3 बिल बने। केशव का उधार 500 रुपये बाकी है। WhatsApp पर याद दिला दूँ?'
  const over = (h: string) => withoutEcho(h, said)
  expect(
    [
      'आज की बिक्री',
      'आज की बिक्री ₹12,500 हुई',
      'अज की बिक्री बारह हज़ार पाँच सौ रुपए हुई तीन बिल बने',
      'केशव का उधार 500 रुपये बाकी है WhatsApp पर याद दिला दो',
      'की बिक्री 12500 रुपये हुई 3 बिल',
    ]
      .map(over)
      .map(x => (x.split(' ').length < 3 ? '' : x)),
  ).toEqual(['', '', '', '', ''])
  expect(over('आज की बिक्री 12500 रुपये रुको')).toBe('रुको')
  expect(over('आज की बिक्री 12500 रुपये हुई अच्छा केशव को मैसेज डाल दो')).toMatch(/को मैसेज डाल दो$/)
  expect(over('याद दिला दूँ हाँ भेज दो')).toBe('हाँ भेज दो')
  expect(over('याद दिला दूँ हाँ')).toBe('हाँ')
  expect(over('याद दिला दूँ नहीं')).toBe('नहीं')
  expect(over('याद दिला दो')).toBe('') // its own question, misheard, is never a yes
  expect(over('कल की बिक्री बताओ')).toBe('कल की बिक्री बताओ')
})

test('turns end by a pause, by Send or by the final words; speaking over the assistant cuts it off', () => {
  vi.useFakeTimers()
  const start = () => {
    const on = { words: vi.fn(), said: vi.fn(), cut: vi.fn() },
      flush = vi.fn()
    return { ...on, flush, t: turns(on, flush) }
  }
  const a = start()
  a.t.heard(['aaj'], false)
  vi.advanceTimersByTime(1500)
  a.t.heard(['aaj ki bikri'], false)
  vi.advanceTimersByTime(1500)
  expect(a.flush).not.toHaveBeenCalled()
  vi.advanceTimersByTime(200)
  expect(a.flush).toHaveBeenCalledOnce()
  a.t.heard(['aaj ki bikri', 'aaj ki bakri'], true)
  expect(a.said).toHaveBeenCalledWith(['aaj ki bikri', 'aaj ki bakri'])
  a.t.heard(['kal ki'], false)
  a.t.send()
  vi.advanceTimersByTime(1300)
  expect(a.said).toHaveBeenLastCalledWith(['kal ki'])
  a.t.heard(['kal ki'], true)
  expect(a.said).toHaveBeenCalledTimes(2) // no final words in time; when they come they are not a new turn
  a.t.heard([], true)
  a.t.heard(['stock'], true)
  expect(a.said).toHaveBeenCalledTimes(3) // quiet moments are nothing; the ear is still open
  const b = start()
  b.t.talk('आज की बिक्री 500 रुपये हुई। लिख दूँ?')
  b.t.heard(['आज की बिक्री'], false)
  b.t.heard(['आज की बिक्री 500 रुपये'], true)
  expect(b.cut).not.toHaveBeenCalled()
  expect(b.said).not.toHaveBeenCalled()
  b.t.heard(['अच्छा कल का बताओ'], false)
  expect(b.cut).toHaveBeenCalled()
  b.t.talk(null)
  b.t.heard(['अच्छा कल का बताओ ना'], true)
  expect(b.said).toHaveBeenCalledWith(['अच्छा कल का बताओ ना'])
  const c = start()
  c.t.talk('500 रुपये। लिख दूँ?')
  c.t.heard(['लिख'], false)
  c.t.talk(null)
  c.t.heard(['लिख दो'], true)
  expect(c.said).not.toHaveBeenCalled() // its own question
  vi.advanceTimersByTime(1000)
  c.t.heard(['लिख दो'], true)
  expect(c.said).toHaveBeenCalledWith(['लिख दो']) // the person
  const d = start()
  d.t.talk('लिख दूँ?')
  d.t.heard(['हाँ'], true)
  expect(d.said).toHaveBeenCalledWith(['हाँ'])
  vi.useRealTimers()
})
