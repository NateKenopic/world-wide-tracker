import type { Camera } from '../../data/schemas'

const createMetaLine = (label: string, value: string): HTMLParagraphElement => {
  const line = document.createElement('p')
  line.className = 'camera-popup__line'

  const strong = document.createElement('strong')
  strong.textContent = `${label}: `
  line.appendChild(strong)
  line.append(value)
  return line
}

export const createMarkerPopupContent = (
  camera: Camera,
  onViewFeed: (camera: Camera) => void,
): HTMLElement => {
  const container = document.createElement('section')
  container.className = 'camera-popup'

  const title = document.createElement('h3')
  title.className = 'camera-popup__title'
  title.textContent = camera.name
  container.appendChild(title)

  container.appendChild(createMetaLine('Country', camera.country))
  container.appendChild(createMetaLine('Region', camera.region))
  container.appendChild(createMetaLine('Status', camera.status))
  container.appendChild(createMetaLine('Notes', camera.notes))

  const button = document.createElement('button')
  button.className = 'camera-popup__button'
  button.type = 'button'
  button.textContent = 'View Feed'
  button.addEventListener('click', () => onViewFeed(camera))
  container.appendChild(button)

  return container
}
