// Attributes that make a heading or span work as a button, keyboard included.
export function pressable(onpress: () => void) {
  return {
    role: 'button',
    tabindex: 0,
    onclick: onpress,
    onkeydown(event: KeyboardEvent) {
      if (event.key !== 'Enter' && event.key !== ' ') return
      event.preventDefault()
      onpress()
    },
  }
}
