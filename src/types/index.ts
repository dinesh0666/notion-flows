// A Flow is a Notion page whose text content is the automation logic
export interface Flow {
  id: string               // Notion page ID
  name: string             // Page title
  rules: string            // Full page text content — this IS the "code"
  trigger: FlowTrigger
  lastEditedAt: Date
  enabled: boolean         // false if page has "disabled" tag
  tags: string[]
  notionUrl: string
}

export type FlowTrigger =
  | { type: 'manual' }
  | { type: 'schedule'; cron: string }

export interface FlowRunResult {
  flowId: string
  flowName: string
  startedAt: Date
  completedAt: Date
  success: boolean
  summary: string
  actionsPerformed: string[]
  recordsAffected: number
  notionWrites: NotionWrite[]
  error?: string
}

export interface NotionWrite {
  type: 'created' | 'updated'
  pageId: string
  title: string
  url?: string
}
