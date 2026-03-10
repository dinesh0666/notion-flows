import Anthropic from '@anthropic-ai/sdk'
import chalk from 'chalk'
import type { Flow, FlowRunResult } from '../types/index.js'
import { NotionRuntime } from '../runtime/notion.js'

export class FlowExecutor {
  private claude: Anthropic
  private notion: NotionRuntime

  constructor(anthropicApiKey: string, notionApiKey: string) {
    this.claude = new Anthropic({ apiKey: anthropicApiKey })
    this.notion = new NotionRuntime(notionApiKey)
  }

  async execute(flow: Flow, dbContext: string, verbose = true): Promise<FlowRunResult> {
    const startedAt = new Date()
    const actionsPerformed: string[] = []
    let finalSummary = ''
    let success = false
    let errorMsg: string | undefined

    const today = new Date().toISOString().split('T')[0]

    const systemPrompt = `You are a Notion automation executor. Today's date is ${today}.

Available Notion databases:
${dbContext}

Rules:
1. The flow page content IS the instructions — execute it precisely.
2. Translate natural language conditions (e.g. "7 days ago") into real date calculations.
3. Execute ALL actions described in the flow.
4. Write rich formatted content when creating pages.
5. After completing all tasks, end with a concise summary of exactly what was done.`

    const userPrompt = `Execute this flow immediately: "${flow.name}"

--- FLOW INSTRUCTIONS ---
${flow.rules}
--- END INSTRUCTIONS ---

Execute all instructions now. Do not ask for confirmation.`

    const messages: Anthropic.MessageParam[] = [
      { role: 'user', content: userPrompt },
    ]

    try {
      let toolCallCount = 0
      const MAX_ITERATIONS = 30

      while (toolCallCount < MAX_ITERATIONS) {
        const response = await this.claude.messages.create({
          model: 'claude-opus-4-5',
          max_tokens: 4096,
          system: systemPrompt,
          tools: this.notion.getMCPTools() as Anthropic.Tool[],
          messages,
        })

        // Add assistant response to history
        messages.push({ role: 'assistant', content: response.content })

        if (response.stop_reason === 'end_turn') {
          // Extract final text summary
          for (const block of response.content) {
            if (block.type === 'text') {
              finalSummary = block.text
              break
            }
          }
          success = true
          break
        }

        if (response.stop_reason === 'tool_use') {
          const toolResults: Anthropic.ToolResultBlockParam[] = []

          for (const block of response.content) {
            if (block.type === 'text' && block.text.trim() && verbose) {
              console.log(chalk.dim(`  💭 ${block.text.trim().split('\n')[0]}`))
            }

            if (block.type === 'tool_use') {
              toolCallCount++
              if (verbose) {
                process.stdout.write(
                  chalk.cyan(`  🔧 ${block.name} (${toolCallCount}/${MAX_ITERATIONS})`)
                )
              }

              try {
                const result = await this.notion.executeTool(
                  block.name,
                  block.input as Record<string, unknown>
                )

                if (verbose) {
                  console.log(chalk.green(' ✓'))
                }

                actionsPerformed.push(`${block.name}`)

                toolResults.push({
                  type: 'tool_result',
                  tool_use_id: block.id,
                  content: JSON.stringify(result),
                })
              } catch (toolErr) {
                if (verbose) {
                  console.log(chalk.red(' ✗'))
                }
                const errMsg = toolErr instanceof Error ? toolErr.message : String(toolErr)
                toolResults.push({
                  type: 'tool_result',
                  tool_use_id: block.id,
                  content: `Error: ${errMsg}`,
                  is_error: true,
                })
              }
            }
          }

          messages.push({ role: 'user', content: toolResults })
        } else {
          // Unexpected stop reason — break to avoid infinite loop
          break
        }
      }

      // Append run log to flow page
      if (finalSummary) {
        await this.notion.appendRunLog(flow.id, finalSummary, actionsPerformed)
      }
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : String(err)
      success = false
    }

    const completedAt = new Date()

    return {
      flowId: flow.id,
      flowName: flow.name,
      startedAt,
      completedAt,
      success,
      summary: finalSummary || errorMsg || 'No summary available',
      actionsPerformed,
      recordsAffected: actionsPerformed.filter(
        (a) => a === 'notion_update_page' || a === 'notion_create_page'
      ).length,
      notionWrites: [],
      error: errorMsg,
    }
  }
}
