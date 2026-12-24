import posthog, { type Properties } from 'posthog-js'

export function startAnalytics() {
  posthog.init('phc_BSvL6de4HPva0n9vVCSHQQyPpusblaA3JGpn45wy9h9', {
    api_host: 'https://app.posthog.com',
    // Replays show the editor's text as asterisks, and never what's typed into a
    // field. Everything else that shows people's writing has the ph-no-capture
    // class, which leaves it out of replays and autocapture altogether. These win
    // over the masking set in the PostHog project.
    session_recording: { maskTextSelector: '#good-input', maskAllInputs: true },
  })
}

// Never pass the user's own writing: see keywordEventProperties in analysis.ts.
export function track(event: string, properties: Properties = {}) {
  if (window.location.host === 'localhost:8080') return
  posthog.capture(event, properties)
}
