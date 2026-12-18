import type { FullConfig } from '@playwright/test'
import { preview } from 'vite'

/** In-process preview keeps server lifetime tied to the tests, including on Windows. */
export default async function startPreview(config: FullConfig) {
  const url = new URL(config.projects[0].use.baseURL!)
  const server = await preview({
    preview: { host: url.hostname, port: Number(url.port), strictPort: true },
  })
  return () => server.close()
}
