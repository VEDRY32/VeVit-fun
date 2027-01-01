/** Jen to, co z běhového prostředí Workers používá `cloudflare.ts`. */
declare module 'cloudflare:node' {
  export function handleAsNodeRequest(port: number, request: Request): Promise<Response>;
}
