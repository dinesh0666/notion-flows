import { Client } from '@notionhq/client'
import chalk from 'chalk'

export async function setupWorkspace(rootPageId: string, apiKey: string): Promise<void> {
  const notion = new Client({ auth: apiKey })

  console.log(chalk.bold('\n⚡ notion-flows workspace setup\n'))

  // ─── Step 1: Create registry page ────────────────────────────────────────
  console.log(chalk.cyan('Creating registry page...'))

  const registryPage = await notion.pages.create({
    parent: { page_id: rootPageId },
    properties: {
      title: {
        title: [{ type: 'text', text: { content: '⚡ notion-flows' } }],
      },
    },
    children: [
      {
        object: 'block',
        type: 'callout',
        callout: {
          rich_text: [
            {
              type: 'text',
              text: {
                content:
                  'Each child page is an executable flow. Edit a page to change its behavior.',
              },
            },
          ],
          icon: { type: 'emoji', emoji: '⚡' },
          color: 'blue_background',
        },
      },
      {
        object: 'block',
        type: 'divider',
        divider: {},
      },
      {
        object: 'block',
        type: 'heading_2',
        heading_2: {
          rich_text: [{ type: 'text', text: { content: '📂 Your Flows' } }],
        },
      },
    ],
  })

  const registryPageId = registryPage.id
  console.log(chalk.green(`✓ Registry page created: ${registryPageId}`))

  // ─── Step 2: Create 3 databases ──────────────────────────────────────────

  console.log(chalk.cyan('Creating Contacts database...'))
  const contactsDb = await notion.databases.create({
    parent: { page_id: rootPageId },
    title: [{ type: 'text', text: { content: '👥 Contacts' } }],
    properties: {
      Name: { title: {} },
      Email: { email: {} },
      Company: { rich_text: {} },
      Status: {
        select: {
          options: [
            { name: 'Lead', color: 'gray' },
            { name: 'Prospect', color: 'blue' },
            { name: 'Proposal', color: 'yellow' },
            { name: 'Customer', color: 'green' },
            { name: 'Churned', color: 'red' },
          ],
        },
      },
      'Deal Value': { number: { format: 'dollar' } },
      'Last Contacted': { date: {} },
      'Next Action': { rich_text: {} },
      Notes: { rich_text: {} },
      Tags: {
        multi_select: {
          options: [
            { name: 'hot', color: 'red' },
            { name: 'cold', color: 'blue' },
            { name: 'vip', color: 'purple' },
          ],
        },
      },
    },
  })
  console.log(chalk.green(`✓ Contacts database: ${contactsDb.id}`))

  console.log(chalk.cyan('Creating Content Pipeline database...'))
  const contentDb = await notion.databases.create({
    parent: { page_id: rootPageId },
    title: [{ type: 'text', text: { content: '📝 Content Pipeline' } }],
    properties: {
      Title: { title: {} },
      Format: {
        select: {
          options: [
            { name: 'Blog Post' },
            { name: 'Thread' },
            { name: 'Newsletter' },
            { name: 'Video Script' },
          ],
        },
      },
      Platform: {
        select: {
          options: [
            { name: 'Twitter/X' },
            { name: 'LinkedIn' },
            { name: 'Blog' },
            { name: 'Newsletter' },
            { name: 'YouTube' },
          ],
        },
      },
      Status: {
        select: {
          options: [
            { name: 'Idea', color: 'gray' },
            { name: 'Draft', color: 'yellow' },
            { name: 'Ready', color: 'green' },
            { name: 'Published', color: 'blue' },
          ],
        },
      },
      Hook: { rich_text: {} },
      ROI: {
        select: {
          options: [
            { name: 'High', color: 'green' },
            { name: 'Medium', color: 'yellow' },
            { name: 'Low', color: 'red' },
          ],
        },
      },
    },
  })
  console.log(chalk.green(`✓ Content Pipeline database: ${contentDb.id}`))

  console.log(chalk.cyan('Creating Revenue database...'))
  const revenueDb = await notion.databases.create({
    parent: { page_id: rootPageId },
    title: [{ type: 'text', text: { content: '💰 Revenue' } }],
    properties: {
      Name: { title: {} },
      Amount: { number: { format: 'dollar' } },
      Source: {
        select: {
          options: [
            { name: 'Freelance' },
            { name: 'Product' },
            { name: 'Consulting' },
            { name: 'Affiliate' },
          ],
        },
      },
      Date: { date: {} },
      Notes: { rich_text: {} },
    },
  })
  console.log(chalk.green(`✓ Revenue database: ${revenueDb.id}`))

  // ─── Step 3: Create 3 example flow pages ─────────────────────────────────

  console.log(chalk.cyan('\nCreating example flows...'))

  await notion.pages.create({
    parent: { page_id: registryPageId },
    properties: {
      title: {
        title: [{ type: 'text', text: { content: '🔥 Follow Up Cold Leads' } }],
      },
    },
    children: [
      paragraph(`This flow finds leads who haven't been contacted in 7 or more days\nand drafts personalized follow-up messages.`),
      heading2('Conditions'),
      bullet('Check Contacts DB for Status = "Lead" or "Prospect"'),
      bullet('Filter where Last Contacted is 7+ days ago'),
      bullet('If Deal Value over $2,000, tag as hot'),
      heading2('Actions'),
      bullet('Draft a warm, professional follow-up for each contact'),
      bullet('Update "Next Action" field with the draft message'),
      bullet('Update "Last Contacted" to today'),
      heading2('Output'),
      paragraph('Append a summary listing every contact updated.'),
      paragraph(''),
      paragraph('Tags: crm, automated'),
    ],
  })
  console.log(chalk.green('✓ Flow 1: 🔥 Follow Up Cold Leads'))

  await notion.pages.create({
    parent: { page_id: registryPageId },
    properties: {
      title: {
        title: [{ type: 'text', text: { content: '📝 Content Idea Generator' } }],
      },
    },
    children: [
      paragraph(
        'Generate 5 high-value content ideas for a TypeScript consulting business\ntargeting early-stage startups, add them to the Content Pipeline database,\nand write a full first draft for the highest ROI idea.'
      ),
      heading2('For each idea, set:'),
      bullet('Format: best format for the content'),
      bullet('Platform: where it performs best'),
      bullet('Status: Idea'),
      bullet('ROI: High/Medium/Low based on lead generation potential'),
      bullet('Hook: the opening line'),
      heading2('Full Draft'),
      paragraph(
        'For the highest ROI idea, write a complete draft in its Notion page:\nhook, intro, 3-5 main points with examples, and a CTA.'
      ),
      paragraph(''),
      paragraph('Tags: content, automated'),
    ],
  })
  console.log(chalk.green('✓ Flow 2: 📝 Content Idea Generator'))

  await notion.pages.create({
    parent: { page_id: registryPageId },
    properties: {
      title: {
        title: [{ type: 'text', text: { content: '📊 Weekly CEO Brief' } }],
      },
    },
    children: [
      paragraph(
        'Generate a weekly executive brief by reading all databases,\nthen append it to this page.'
      ),
      heading2('Data to read'),
      bullet('Revenue database: total this month, top sources'),
      bullet('Content Pipeline: count by status'),
      bullet('Contacts: pipeline value, how many need follow-up'),
      heading2('Brief sections'),
      heading3('💰 Revenue Snapshot'),
      heading3('🔥 Top 3 Priorities This Week'),
      heading3('⚠️ Watch List'),
      heading3('📈 One Strategic Recommendation'),
      heading2('Output'),
      paragraph('Append the full brief with today\'s date as the heading.'),
      paragraph(''),
      paragraph('Tags: reporting, weekly'),
    ],
  })
  console.log(chalk.green('✓ Flow 3: 📊 Weekly CEO Brief'))

  // ─── Step 4: Print env vars ───────────────────────────────────────────────

  console.log(chalk.bold.yellow('\n✅ Setup complete! Add these to your .env file:\n'))
  console.log(chalk.white(`FLOWS_REGISTRY_PAGE_ID=${registryPageId}`))
  console.log(chalk.white(`NOTION_CONTACTS_DB_ID=${contactsDb.id}`))
  console.log(chalk.white(`NOTION_CONTENT_DB_ID=${contentDb.id}`))
  console.log(chalk.white(`NOTION_REVENUE_DB_ID=${revenueDb.id}`))
  console.log()
}

// ─── Block helpers ────────────────────────────────────────────────────────────

function paragraph(text: string) {
  return {
    object: 'block' as const,
    type: 'paragraph' as const,
    paragraph: {
      rich_text: [{ type: 'text' as const, text: { content: text } }],
    },
  }
}

function heading2(text: string) {
  return {
    object: 'block' as const,
    type: 'heading_2' as const,
    heading_2: {
      rich_text: [{ type: 'text' as const, text: { content: text } }],
    },
  }
}

function heading3(text: string) {
  return {
    object: 'block' as const,
    type: 'heading_3' as const,
    heading_3: {
      rich_text: [{ type: 'text' as const, text: { content: text } }],
    },
  }
}

function bullet(text: string) {
  return {
    object: 'block' as const,
    type: 'bulleted_list_item' as const,
    bulleted_list_item: {
      rich_text: [{ type: 'text' as const, text: { content: text } }],
    },
  }
}
