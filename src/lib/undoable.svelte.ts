// Deleting something with a way back, and saying so when the server can't be reached.
export class Undoable {
  failed = $state(false)
  undo = $state.raw<(() => Promise<void>) | null>(null)

  async run(action: () => Promise<(() => Promise<void>) | void>) {
    this.failed = false
    try {
      this.undo = (await action()) ?? null
    } catch {
      this.failed = true
    }
  }
}
