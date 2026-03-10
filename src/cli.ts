import 'dotenv/config'
import chalk from 'chalk'
import ora from 'ora'
import { NotionRuntime } from './runtime/notion.js'
import { FlowExecutor } from './executor/flow-executor.js'
import { setupWorkspace } from './utils/setup.js'
import type { FlowRunResult } from './types/index.js'

const VERSION = '1.0.0'

// ─── Env helpers ──────────────────────────────────────────────────────────────

function requireEnv(...keys: string[]): void {
  const missing = keys.filter((k) => !process.env[k])
  if (missing.length > 0) {
    console.error(chalk.red(`Missing required env vars: ${missing.join(', ')}`))
    console.error(chalk.dim('Copy .env.example → .env and fill in the values.'))
    process.exit(1)
  }
}

function buildDbContext(): string {
  const parts: string[] = []
  if (process.env.NOTION_CONTACTS_DB_ID)
    parts.push(`Contacts (CRM) database: ${process.env.NOTION_CONTACTS_DB_ID}`)
  if (process.env.NOTION_CONTENT_DB_ID)
    parts.push(`Content Pipeline database: ${process.env.NOTION_CONTENT_DB_ID}`)
  if (process.env.NOTION_REVENUE_DB_ID)
    parts.push(`Revenue database: ${process.env.NOTION_REVENUE_DB_ID}`)
  return parts.join('\n')
}

// ─── CLI ──────────────────────────────────────────────────────────────────────

async function main() {
  const [, , command, ...args] = process.argv

  console.log(chalk.bold.yellow(`\n⚡ notion-flows`) + chalk.dim(`  v${VERSION}\n`))

  switch (command) {
    // ── setup ──────────────────────────────────────────────────────────────
    case 'setup': {
      const pageId = args[0]
      if (!pageId) {
        console.error(chalk.red('Usage: notion-flows setup <notion-page-id>'))
        process.exit(1)
      }
      requireEnv('NOTION_API_KEY')
      await setupWorkspace(pageId, process.env.NOTION_API_KEY!)
      break
    }

    // ── list ───────────────────────────────────────────────────────────────
    case 'list': {
      requireEnv('NOTION_API_KEY', 'FLOWS_REGISTRY_PAGE_ID')
      const runtime = new NotionRuntime(process.env.NOTION_API_KEY!)
      const spinner = ora('Discovering flows...').start()

      const flows = await runtime.discoverFlows(process.env.FLOWS_REGISTRY_PAGE_ID!)
      spinner.stop()

      if (flows.length === 0) {
        console.log(chalk.dim('No flows found. Run `setup` first.'))
        break
      }

      console.log(chalk.bold(`Found ${flows.length} flow(s):\n`))
      for (const flow of flows) {
        const dot = flow.enabled ? chalk.green('●') : chalk.gray('○')
        const name = flow.enabled ? chalk.bold(flow.name) : chalk.dim(flow.name)
        const preview = flow.rules.replace(/\n/g, ' ').slice(0, 80)
        console.log(`${dot} ${name}`)
        console.log(`  ${chalk.dim(preview)}`)
        console.log(`  ${chalk.blue(flow.notionUrl)}\n`)
      }
      break
    }

    // ── run ────────────────────────────────────────────────────────────────
    case 'run': {
      requireEnv('NOTION_API_KEY', 'ANTHROPIC_API_KEY', 'FLOWS_REGISTRY_PAGE_ID')

      const nameFilter = args[0]?.toLowerCase()
      const runtime = new NotionRuntime(process.env.NOTION_API_KEY!)
      const executor = new FlowExecutor(
        process.env.ANTHROPIC_API_KEY!,
        process.env.NOTION_API_KEY!
      )

      const spinner = ora('Discovering flows...').start()
      let flows = await runtime.discoverFlows(process.env.FLOWS_REGISTRY_PAGE_ID!)
      spinner.stop()

      flows = flows.filter((f) => f.enabled)
      if (nameFilter) {
        flows = flows.filter((f) => f.name.toLowerCase().includes(nameFilter))
      }

      if (flows.length === 0) {
        console.log(chalk.dim('No matching enabled flows found.'))
        break
      }

      const dbContext = buildDbContext()
      const results: FlowRunResult[] = []

      for (const flow of flows) {
        console.log(chalk.bold.cyan(`\n⚡ Executing: ${flow.name}`))
        console.log(chalk.dim(`   Source: ${flow.notionUrl}`))
        console.log(chalk.dim('─'.repeat(60)))

        const result = await executor.execute(flow, dbContext, true)
        results.push(result)

        if (result.success) {
          console.log(chalk.green(`\n✅ ${result.summary.split('\n')[0]}`))
        } else {
          console.log(chalk.red(`\n❌ Error: ${result.error}`))
        }
      }

      // Summary table
      console.log(chalk.dim('\n' + '─'.repeat(60)))
      console.log(chalk.bold('📊 Run Summary'))
      console.log(chalk.dim('─'.repeat(60)))
      for (const r of results) {
        const duration = ((r.completedAt.getTime() - r.startedAt.getTime()) / 1000).toFixed(1)
        const icon = r.success ? chalk.green('✓') : chalk.red('✗')
        console.log(
          `${icon} ${r.flowName} — ${r.recordsAffected} records, ${duration}s`
        )
      }
      console.log()
      break
    }

    // ── watch ──────────────────────────────────────────────────────────────
    case 'watch': {
      requireEnv('NOTION_API_KEY', 'ANTHROPIC_API_KEY', 'FLOWS_REGISTRY_PAGE_ID')

      const runtime = new NotionRuntime(process.env.NOTION_API_KEY!)
      const executor = new FlowExecutor(
        process.env.ANTHROPIC_API_KEY!,
        process.env.NOTION_API_KEY!
      )
      const dbContext = buildDbContext()

      console.log(chalk.bold('👀 Watching for flow changes (checking every 60s)...'))
      console.log(chalk.dim('Press Ctrl+C to stop.\n'))

      // Seed the last-seen timestamps
      const lastSeen = new Map<string, number>()
      const initial = await runtime.discoverFlows(process.env.FLOWS_REGISTRY_PAGE_ID!)
      for (const f of initial) {
        lastSeen.set(f.id, f.lastEditedAt.getTime())
      }
      console.log(chalk.dim(`Tracking ${initial.length} flow(s).\n`))

      const interval = setInterval(async () => {
        try {
          const flows = await runtime.discoverFlows(process.env.FLOWS_REGISTRY_PAGE_ID!)
          for (const flow of flows) {
            const prev = lastSeen.get(flow.id)
            if (prev === undefined || flow.lastEditedAt.getTime() > prev) {
              lastSeen.set(flow.id, flow.lastEditedAt.getTime())
              if (prev !== undefined && flow.enabled) {
                console.log(chalk.yellow(`\n🔄 Change detected: ${flow.name}`))
                await executor.execute(flow, dbContext, true)
              }
            }
          }
        } catch (err) {
          console.error(chalk.red('Watch error:'), err)
        }
      }, 60_000)

      // Keep process alive
      process.on('SIGINT', () => {
        clearInterval(interval)
        console.log(chalk.dim('\nWatch stopped.'))
        process.exit(0)
      })
      break
    }

    // ── default ────────────────────────────────────────────────────────────
    default: {
      console.log(chalk.bold('Usage:'))
      console.log('  notion-flows setup <page-id>     Scaffold Notion workspace')
      console.log('  notion-flows list                List all flows')
      console.log('  notion-flows run [name]          Run enabled flows (optional filter)')
      console.log('  notion-flows watch               Watch for changes and auto-run')
      console.log()
      console.log(chalk.dim('Examples:'))
      console.log(chalk.dim('  npx tsx src/cli.ts setup abc123def456'))
      console.log(chalk.dim('  npx tsx src/cli.ts run "cold leads"'))
      console.log(chalk.dim('  npx tsx src/cli.ts watch'))
      console.log()
    }
  }
}

main().catch((err) => {
  console.error(chalk.red('\nFatal error:'), err)
  process.exit(1)
})
