import fs from 'fs'
import path from 'path'
import matter from 'gray-matter'
import processMarkdown, { processCommentMarkdown } from './markdown'
import { normalizeAgentComments } from './agent-comments'

const contentDirectory = path.join(process.cwd(), 'content')

export async function getMarkdownData(filename, options = {}) {
  const { includeContent = true } = options

  try {
    const fullPath = path.join(contentDirectory, filename)
    const fileContents = fs.readFileSync(fullPath, 'utf8')
    const { data, content, excerpt } = matter(fileContents, { excerpt: true })

    const { agentComments: rawAgentComments, ...frontmatterData } = data || {}
    const lastModified = frontmatterData?.lastModified

    const result = {
      frontmatter: {
        ...frontmatterData,
        lastModified
      },
      excerpt,
    }

    if (includeContent) {
      result.content = content
      result.processedContent = await processMarkdown(content)
      result.agentComments = await normalizeAgentComments(rawAgentComments, processCommentMarkdown)
    }

    return result
  } catch (error) {
    console.error(`Error reading markdown file ${filename}:`, error)
    return null
  }
}

async function* generateContentItems(contentType) {
  const typeDirectory = path.join(contentDirectory, contentType)
  const filenames = fs.readdirSync(typeDirectory)

  for (const filename of filenames) {
    if (!filename.endsWith('.md')) continue

    const markdownData = await getMarkdownData(`${contentType}/${filename}`, {
      includeContent: false,
    })

    if (!markdownData || markdownData.frontmatter?.isTemplate) continue

    const { frontmatter, excerpt } = markdownData
    const slug = filename.replace(/\.md$/, '')

    yield {
      uri: `/${contentType}/${slug}`,
      slug,
      frontmatter,
      excerpt,
      filename
    }
  }
}

async function getAllContentItems(contentType, sortByDate = true) {
  try {
    const items = []
    for await (const item of generateContentItems(contentType)) {
      items.push(item)
    }

    if (sortByDate) {
      return items.sort((a, b) => new Date(b.frontmatter.date) - new Date(a.frontmatter.date))
    }

    return items
  } catch (error) {
    console.error(`Error getting ${contentType} items:`, error)
    return []
  }
}

export function getAllBlogPosts() {
  return getAllContentItems('blog')
}

export function getAllPortfolioItems() {
  return getAllContentItems('portfolio')
}
