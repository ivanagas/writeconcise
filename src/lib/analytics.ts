import posthog, { type Properties } from 'posthog-js'

export function startAnalytics() {
  posthog.init('phc_BSvL6de4HPva0n9vVCSHQQyPpusblaA3JGpn45wy9h9', {
    api_host: 'https://app.posthog.com',
  })
}

// Never pass the user's own writing: see keywordEventProperties in analysis.ts.
export function track(event: string, properties: Properties = {}) {
  if (window.location.host === 'localhost:8080') return
  posthog.capture(event, properties)
}
