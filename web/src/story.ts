import { find } from './dom.ts'

// The line of the day is drawn once, when it comes into view.
const day = find('#day')
new IntersectionObserver(([entry], self) => {
  if (!entry!.isIntersecting) return
  day.classList.add('seen')
  self.disconnect()
}, { threshold: 0.6 }).observe(day)
