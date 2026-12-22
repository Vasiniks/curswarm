import { createElement as h, StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { useCurswarm } from '../../src/react'

function Card() {
  const [ref, swarm] = useCurswarm<HTMLDivElement>({ autoplay: true, duration: 0.5 })
  Object.assign(window, { swarm })
  return h('div', { ref, id: 'card' }, h('h2', null, 'Rendered by React'), h('p', null, 'Built by a swarm'))
}
function App() {
  const [on, set] = useState(true)
  return h('div', null, h('button', { onClick: () => set(!on) }, 'toggle'), on && h(Card))
}
createRoot(document.getElementById('root')!).render(h(StrictMode, null, h(App)))
