/** What the phone's Back does: close the open sheet, leave the app from its first screen, else go back a step. */
export const backStep = (path: string, idx: number, sheet: boolean, blocked: boolean) =>
  sheet ? 'close' : path === '/' || path === '/login' || (blocked && path === '/subscription') ? 'leave' : idx > 0 ? 'back' : 'home'
