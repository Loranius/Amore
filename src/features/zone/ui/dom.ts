// Дрібні цеглинки інтерфейсу: елемент і кнопка, яку чує VoiceOver.
export function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, html = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (html) node.innerHTML = html;
  return node;
}

export function button(className: string, label: string, html: string, onClick: () => void): HTMLButtonElement {
  const node = element('button', className, html);
  node.type = 'button';
  node.setAttribute('aria-label', label);
  node.addEventListener('click', onClick);
  return node;
}

export function relabel(node: HTMLButtonElement, label: string): void {
  node.textContent = label;
  node.setAttribute('aria-label', label);
}
