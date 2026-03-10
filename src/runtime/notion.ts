import { Client } from '@notionhq/client'
import type { BlockObjectResponse, PartialBlockObjectResponse } from '@notionhq/client/build/src/api-endpoints.js'
import type { Flow, FlowTrigger } from '../types/index.js'

type AnyBlock = BlockObjectResponse | PartialBlockObjectResponse

export class NotionRuntime {
  private notion: Client

  constructor(apiKey: string) {
    this.notion = new Client({ auth: apiKey })
  }

  // ─── Flow Discovery ─────────────────────────────────────────────────────────

  async discoverFlows(registryPageId: string): Promise<Flow[]> {
    const response = await this.notion.blocks.children.list({
      block_id: registryPageId,
    })

    const flows: Flow[] = []
    for (const block of response.results) {
      if ('type' in block && block.type === 'child_page') {
        const flow = await this.loadFlow(block.id)
        if (flow) flows.push(flow)
      }
    }
    return flows
  }

  async loadFlow(pageId: string): Promise<Flow | null> {
    try {
      const page = await this.notion.pages.retrieve({ page_id: pageId })
      const blocksResponse = await this.notion.blocks.children.list({ block_id: pageId })

      // Extract title
      let name = 'Untitled'
      if ('properties' in page) {
        const titleProp = page.properties['title']
        if (titleProp?.type === 'title' && titleProp.title.length > 0) {
          name = titleProp.title.map((t) => t.plain_text).join('')
        }
      }

      const rules = this.blocksToText(blocksResponse.results as AnyBlock[])

      // Parse tags from content
      const tagMatch = rules.match(/tags?:\s*([^\n]+)/i)
      const tags = tagMatch
        ? tagMatch[1].split(',').map((t) => t.trim().toLowerCase())
        : []

      // Parse trigger
      let trigger: FlowTrigger = { type: 'manual' }
      const scheduleMatch = rules.match(/schedule:\s*([\w\s*/,\-]+)/i)
      if (scheduleMatch) {
        trigger = { type: 'schedule', cron: scheduleMatch[1].trim() }
      }

      const enabled = !tags.includes('disabled')

      const lastEditedAt =
        'last_edited_time' in page ? new Date(page.last_edited_time) : new Date()

      const notionUrl =
        'url' in page ? page.url : `https://notion.so/${pageId.replace(/-/g, '')}`

      return {
        id: pageId,
        name,
        rules,
        trigger,
        lastEditedAt,
        enabled,
        tags,
        notionUrl,
      }
    } catch (err) {
      console.error(`Failed to load flow ${pageId}:`, err)
      return null
    }
  }

  // ─── Block → Text conversion ─────────────────────────────────────────────

  private blocksToText(blocks: AnyBlock[]): string {
    const lines: string[] = []

    for (const block of blocks) {
      if (!('type' in block)) continue

      const richText = (arr: Array<{ plain_text: string }>) =>
        arr.map((t) => t.plain_text).join('')

      switch (block.type) {
        case 'paragraph':
          lines.push(richText(block.paragraph.rich_text))
          break
        case 'heading_1':
          lines.push(`# ${richText(block.heading_1.rich_text)}`)
          break
        case 'heading_2':
          lines.push(`## ${richText(block.heading_2.rich_text)}`)
          break
        case 'heading_3':
          lines.push(`### ${richText(block.heading_3.rich_text)}`)
          break
        case 'bulleted_list_item':
          lines.push(`• ${richText(block.bulleted_list_item.rich_text)}`)
          break
        case 'numbered_list_item':
          lines.push(`- ${richText(block.numbered_list_item.rich_text)}`)
          break
        case 'callout':
          lines.push(`[!] ${richText(block.callout.rich_text)}`)
          break
        case 'quote':
          lines.push(`> ${richText(block.quote.rich_text)}`)
          break
        case 'divider':
          lines.push('---')
          break
        default:
          break
      }
    }

    return lines.join('\n')
  }

  // ─── MCP Tool Definitions ────────────────────────────────────────────────

  getMCPTools() {
    return [
      {
        name: 'notion_query_database',
        description: 'Query a Notion database with optional filters and sorts',
        input_schema: {
          type: 'object' as const,
          properties: {
            database_id: { type: 'string' },
            filter: { type: 'object' },
            sorts: { type: 'array', items: { type: 'object' } },
            page_size: { type: 'number' },
          },
          required: ['database_id'],
        },
      },
      {
        name: 'notion_create_page',
        description: 'Create a new page in a Notion database or as child of a page',
        input_schema: {
          type: 'object' as const,
          properties: {
            parent_id: { type: 'string' },
            parent_type: { type: 'string', enum: ['database_id', 'page_id'] },
            properties: { type: 'object' },
            content_blocks: { type: 'array', items: { type: 'object' } },
          },
          required: ['parent_id', 'parent_type', 'properties'],
        },
      },
      {
        name: 'notion_update_page',
        description: 'Update properties of an existing Notion page',
        input_schema: {
          type: 'object' as const,
          properties: {
            page_id: { type: 'string' },
            properties: { type: 'object' },
          },
          required: ['page_id', 'properties'],
        },
      },
      {
        name: 'notion_append_blocks',
        description: 'Append formatted content blocks to a Notion page',
        input_schema: {
          type: 'object' as const,
          properties: {
            page_id: { type: 'string' },
            blocks: { type: 'array', items: { type: 'object' } },
          },
          required: ['page_id', 'blocks'],
        },
      },
      {
        name: 'notion_get_page',
        description: 'Retrieve a page and its properties by ID',
        input_schema: {
          type: 'object' as const,
          properties: {
            page_id: { type: 'string' },
          },
          required: ['page_id'],
        },
      },
    ]
  }

  // ─── Tool Executor ────────────────────────────────────────────────────────

  async executeTool(name: string, input: Record<string, unknown>): Promise<unknown> {
    switch (name) {
      case 'notion_query_database': {
        const { database_id, filter, sorts, page_size } = input as {
          database_id: string
          filter?: object
          sorts?: object[]
          page_size?: number
        }
        return this.notion.databases.query({
          database_id,
          ...(filter ? { filter: filter as Parameters<Client['databases']['query']>[0]['filter'] } : {}),
          ...(sorts ? { sorts: sorts as Parameters<Client['databases']['query']>[0]['sorts'] } : {}),
          ...(page_size ? { page_size } : {}),
        })
      }

      case 'notion_create_page': {
        const { parent_id, parent_type, properties, content_blocks } = input as {
          parent_id: string
          parent_type: 'database_id' | 'page_id'
          properties: object
          content_blocks?: object[]
        }
        const parent =
          parent_type === 'database_id'
            ? { database_id: parent_id }
            : { page_id: parent_id }
        return this.notion.pages.create({
          parent: parent as Parameters<Client['pages']['create']>[0]['parent'],
          properties: properties as Parameters<Client['pages']['create']>[0]['properties'],
          ...(content_blocks
            ? { children: content_blocks as Parameters<Client['pages']['create']>[0]['children'] }
            : {}),
        })
      }

      case 'notion_update_page': {
        const { page_id, properties } = input as {
          page_id: string
          properties: object
        }
        return this.notion.pages.update({
          page_id,
          properties: properties as Parameters<Client['pages']['update']>[0]['properties'],
        })
      }

      case 'notion_append_blocks': {
        const { page_id, blocks } = input as { page_id: string; blocks: object[] }
        return this.notion.blocks.children.append({
          block_id: page_id,
          children: blocks as Parameters<Client['blocks']['children']['append']>[0]['children'],
        })
      }

      case 'notion_get_page': {
        const { page_id } = input as { page_id: string }
        return this.notion.pages.retrieve({ page_id })
      }

      default:
        throw new Error(`Unknown tool: ${name}`)
    }
  }

  // ─── Run Log ─────────────────────────────────────────────────────────────

  async appendRunLog(
    flowPageId: string,
    summary: string,
    actions: string[],
  ): Promise<void> {
    const timestamp = new Date().toLocaleString()
    await this.notion.blocks.children.append({
      block_id: flowPageId,
      children: [
        {
          object: 'block',
          type: 'divider',
          divider: {},
        },
        {
          object: 'block',
          type: 'callout',
          callout: {
            rich_text: [
              {
                type: 'text',
                text: { content: `✅ Run at ${timestamp}: ${summary}` },
              },
            ],
            icon: { type: 'emoji', emoji: '🤖' },
            color: 'green_background',
          },
        },
        {
          object: 'block',
          type: 'bulleted_list_item',
          bulleted_list_item: {
            rich_text: [
              {
                type: 'text',
                text: { content: actions.join(' • ') },
              },
            ],
          },
        },
      ] as Parameters<Client['blocks']['children']['append']>[0]['children'],
    })
  }
}
