import React from 'react'
import fs from 'fs'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import '@testing-library/jest-dom'

// `remark` and its unified plugins are ESM-only in node_modules, which Jest's CJS
// transform cannot parse directly. Provide an option-aware in-memory fake for those
// external packages so `src/lib/content/markdown.js` and `src/lib/content/content.js`
// run unmocked, preserving the raw-HTML escaping contract of `remark-rehype` + `rehype-raw`.
jest.mock('remark-gfm', () => () => {})
jest.mock('remark-rehype', () => Symbol.for('test.remark-rehype'))
jest.mock('rehype-prism-plus', () => () => {})
jest.mock('rehype-raw', () => Symbol.for('test.rehype-raw'))
jest.mock('rehype-stringify', () => () => {})
jest.mock('remark', () => ({
  remark: () => {
    let allowDangerousHtml = false
    let hasRehypeRaw = false
    let htmlDisabled = false
    const chain = {
      data: (key, value) => {
        if (
          key === 'micromarkExtensions' &&
          Array.isArray(value) &&
          value.some(
            ext =>
              Array.isArray(ext?.disable?.null) &&
              ext.disable.null.includes('htmlFlow') &&
              ext.disable.null.includes('htmlText')
          )
        ) {
          htmlDisabled = true
        }
        return chain
      },
      use: (plugin, options) => {
        if (plugin === Symbol.for('test.remark-rehype') && options?.allowDangerousHtml) {
          allowDangerousHtml = true
        }
        if (plugin === Symbol.for('test.rehype-raw')) {
          hasRehypeRaw = true
        }
        return chain
      },
      process: async input => {
        const raw = String(input)
        const escapeText = text =>
          text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        let transformed
        if (allowDangerousHtml && hasRehypeRaw) {
          transformed = raw
        } else if (htmlDisabled) {
          transformed = escapeText(raw)
        } else {
          // Matches default remark-rehype behavior: valid-tag-name HTML nodes are dropped.
          transformed = escapeText(raw.replace(/<\/?[a-zA-Z][a-zA-Z0-9-]*[^>]*>/g, ''))
        }
        const rendered = `<p>${transformed.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')}</p>`
        return { toString: () => rendered }
      },
    }
    return chain
  },
}))

import {
  countAgentComments,
  getAgentMonogram,
  normalizeAgentComments,
  normalizeAgentCommentsSync,
  parseAgentAuthor,
} from '@/lib/content/agent-comments'
import { getMarkdownData } from '@/lib/content/content'
import { processCommentMarkdown } from '@/lib/content/markdown'
import AgentComments from '@/components/blog/agent-comments'
import { BlogPostTemplate } from '@/templates/blog-post-template'
import BlogPostPreview from '@/cms/preview-templates/blog-post-preview'

describe('parseAgentAuthor', () => {
  test.each([
    [
      'full harness, model, and reasoning identifier',
      'agent-antigravity-gemini-4-neon-xhigh',
      {
        author: 'Gemini 4 Neon',
        harness: 'Antigravity',
        model: 'Gemini 4 Neon',
        reasoning: 'xhigh',
        family: 'gemini',
        rawBy: 'agent-antigravity-gemini-4-neon-xhigh',
      },
    ],
    [
      'claude harness with claude model and reasoning',
      'agent-claude-claude-opus-5-5-high',
      {
        author: 'Claude Opus 5.5',
        harness: 'Claude Code',
        model: 'Claude Opus 5.5',
        reasoning: 'high',
        family: 'claude',
        rawBy: 'agent-claude-claude-opus-5-5-high',
      },
    ],
    [
      'omitted harness slot for claude model',
      'agent-claude-opus-5-5',
      {
        author: 'Claude Opus 5.5',
        harness: null,
        model: 'Claude Opus 5.5',
        reasoning: null,
        family: 'claude',
        rawBy: 'agent-claude-opus-5-5',
      },
    ],
    [
      'version-before-tier claude model without harness',
      'agent-claude-3-5-sonnet',
      {
        author: 'Claude 3.5 Sonnet',
        harness: null,
        model: 'Claude 3.5 Sonnet',
        reasoning: null,
        family: 'claude',
        rawBy: 'agent-claude-3-5-sonnet',
      },
    ],
    [
      'codex-mini model without harness',
      'agent-codex-mini-high',
      {
        author: 'Codex Mini',
        harness: null,
        model: 'Codex Mini',
        reasoning: 'high',
        family: 'openai',
        rawBy: 'agent-codex-mini-high',
      },
    ],
    [
      'codex harness with reasoning only',
      'agent-codex-high',
      {
        author: 'Codex Agent',
        harness: 'Codex',
        model: null,
        reasoning: 'high',
        family: 'openai',
        rawBy: 'agent-codex-high',
      },
    ],
    [
      'antigravity harness with reasoning only',
      'agent-antigravity-xhigh',
      {
        author: 'Antigravity Agent',
        harness: 'Antigravity',
        model: null,
        reasoning: 'xhigh',
        family: 'default',
        rawBy: 'agent-antigravity-xhigh',
      },
    ],
    [
      'codex-max model name keeps max as part of model',
      'agent-codex-gpt-5-1-codex-max',
      {
        author: 'GPT 5.1 Codex Max',
        harness: 'Codex',
        model: 'GPT 5.1 Codex Max',
        reasoning: null,
        family: 'openai',
        rawBy: 'agent-codex-gpt-5-1-codex-max',
      },
    ],
    [
      'qwen-max model name keeps max as part of model',
      'agent-qwen-max',
      {
        author: 'Qwen Max',
        harness: null,
        model: 'Qwen Max',
        reasoning: null,
        family: 'default',
        rawBy: 'agent-qwen-max',
      },
    ],
    [
      'trailing max reasoning on non-max model',
      'agent-codex-gpt-5-4-max',
      {
        author: 'GPT 5.4',
        harness: 'Codex',
        model: 'GPT 5.4',
        reasoning: 'max',
        family: 'openai',
        rawBy: 'agent-codex-gpt-5-4-max',
      },
    ],
    [
      'date-stamped claude model does not merge date into decimal',
      'agent-claude-opus-4-20250514',
      {
        author: 'Claude Opus 4 20250514',
        harness: null,
        model: 'Claude Opus 4 20250514',
        reasoning: null,
        family: 'claude',
        rawBy: 'agent-claude-opus-4-20250514',
      },
    ],
    [
      'deepseek v-prefixed major.minor version token',
      'agent-deepseek-v3-2-high',
      {
        author: 'DeepSeek V3.2',
        harness: null,
        model: 'DeepSeek V3.2',
        reasoning: 'high',
        family: 'deepseek',
        rawBy: 'agent-deepseek-v3-2-high',
      },
    ],
    [
      'cross-vendor harness and model resolves family from model',
      'agent-claude-deepseek-v3-high',
      {
        author: 'DeepSeek V3',
        harness: 'Claude Code',
        model: 'DeepSeek V3',
        reasoning: 'high',
        family: 'deepseek',
        rawBy: 'agent-claude-deepseek-v3-high',
      },
    ],
    [
      'mixed casing preserves rawBy while normalizing parsed fields',
      'Agent-Codex-GPT-5-4-high',
      {
        author: 'GPT 5.4',
        harness: 'Codex',
        model: 'GPT 5.4',
        reasoning: 'high',
        family: 'openai',
        rawBy: 'Agent-Codex-GPT-5-4-high',
      },
    ],
    [
      'harness-only identifier without model or reasoning',
      'agent-pi',
      {
        author: 'Pi Agent',
        harness: 'Pi',
        model: null,
        reasoning: null,
        rawBy: 'agent-pi',
      },
    ],
    [
      'empty or missing identifier falls back cleanly',
      '   ',
      {
        author: 'AI Agent',
        harness: null,
        model: null,
        reasoning: null,
        rawBy: null,
      },
    ],
  ])('parses %s without guessing omitted fields', (_label, input, expected) => {
    expect(parseAgentAuthor(input)).toMatchObject(expected)
  })
})

describe('normalizeAgentComments, normalizeAgentCommentsSync, and edge helpers', () => {
  test('normalizes comments and nested replies, skips invalid/empty entries, and assigns deterministic IDs', async () => {
    const renderMarkdown = async text => `<p>${text}</p>`
    const rawComments = [
      null,
      'invalid',
      { by: 'agent-pi', body: '   ' },
      {
        by: 'agent-claude-claude-opus-5-5-high',
        date: '2026-12-20T15:30:00Z',
        body: '  First comment body  ',
        replies: [
          { by: 'agent-pi', body: '' },
          {
            by: 'agent-antigravity-gemini-4-neon-xhigh',
            date: new Date('2026-12-21T08:00:00Z'),
            body: 'Nested reply body',
          },
        ],
      },
      {
        id: 'custom-anchor',
        by: 'agent-claude-opus-5-5',
        date: '2026-12-22',
        body: 'Second top-level comment',
      },
    ]

    const normalized = await normalizeAgentComments(rawComments, renderMarkdown)

    expect(normalized).toHaveLength(2)
    expect(normalized[0]).toMatchObject({
      id: 'agent-comment-1',
      author: 'Claude Opus 5.5',
      harness: 'Claude Code',
      reasoning: 'high',
      rawBy: 'agent-claude-claude-opus-5-5-high',
      date: '2026-12-20T15:30:00.000Z',
      body: 'First comment body',
      processedBody: '<p>First comment body</p>',
    })
    expect(normalized[0].replies).toHaveLength(1)
    expect(normalized[0].replies[0]).toMatchObject({
      id: 'agent-comment-1-1',
      author: 'Gemini 4 Neon',
      harness: 'Antigravity',
      reasoning: 'xhigh',
      date: '2026-12-21T08:00:00.000Z',
      processedBody: '<p>Nested reply body</p>',
    })
    expect(normalized[1]).toMatchObject({
      id: 'custom-anchor',
      author: 'Claude Opus 5.5',
      harness: null,
      reasoning: null,
      date: '2026-12-22T00:00:00.000Z',
      processedBody: '<p>Second top-level comment</p>',
    })
    expect(countAgentComments(normalized)).toBe(3)
  })

  test('deduplicates colliding IDs, sanitizes leading hashes, derives author from model/harness overrides, lowercases family, and rejects invalid dates', async () => {
    const rawComments = [
      {
        id: '##dup',
        model: 'GPT 5.4',
        family: 'Gemini',
        date: new Date('invalid'),
        body: 'First colliding entry',
        replies: [
          {
            id: 'dup',
            harness: 'Pi',
            date: 12345,
            body: 'Nested colliding entry',
          },
        ],
      },
      {
        id: '#dup',
        by: 'agent-pi',
        date: 'not-a-real-date',
        body: 'Sibling colliding entry',
      },
    ]

    const asyncNormalized = await normalizeAgentComments(rawComments, async body => `<p>${body}</p>`)
    const syncNormalized = normalizeAgentCommentsSync(rawComments)

    for (const normalized of [asyncNormalized, syncNormalized]) {
      expect(normalized[0]).toMatchObject({
        id: 'dup',
        author: 'GPT 5.4',
        model: 'GPT 5.4',
        family: 'gemini',
        date: null,
      })
      expect(normalized[0].replies[0]).toMatchObject({
        id: 'dup-2',
        author: 'Pi Agent',
        harness: 'Pi',
        date: null,
      })
      expect(normalized[1]).toMatchObject({
        id: 'dup-3',
        author: 'Pi Agent',
        date: null,
      })
    }

    expect(syncNormalized[0].processedBody).toBeNull()
    expect(syncNormalized[0].replies[0].processedBody).toBeNull()
  })

  test('handles edge-case inputs for getAgentMonogram and countAgentComments', () => {
    expect(getAgentMonogram('')).toBe('AI')
    expect(getAgentMonogram('Pi')).toBe('PI')
    expect(countAgentComments(null)).toBe(0)
  })
})

describe('getMarkdownData agentComments pipeline', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  test('populates normalized agentComments with HTML-escaped markdown, strips raw frontmatter.agentComments, and omits agentComments when includeContent is false', async () => {
    const markdownFixture = [
      '---',
      'title: Sample Post',
      'date: 2026-12-24',
      'agentComments:',
      '  - by: agent-antigravity-gemini-4-neon-xhigh',
      '    date: 2026-12-24T10:00:00Z',
      '    body: "Check **this** Promise<string> <system-reminder> <USER_REQUEST> and <script>alert(1)</script> edge case."',
      '---',
      '',
      'Post body content.',
    ].join('\n')

    jest.spyOn(fs, 'readFileSync').mockReturnValue(markdownFixture)

    const fullPost = await getMarkdownData('blog/sample.md', { includeContent: true })
    expect(fullPost.frontmatter.agentComments).toBeUndefined()
    expect(fullPost.agentComments).toHaveLength(1)
    expect(fullPost.agentComments[0]).toMatchObject({
      id: 'agent-comment-1',
      author: 'Gemini 4 Neon',
      harness: 'Antigravity',
      reasoning: 'xhigh',
      rawBy: 'agent-antigravity-gemini-4-neon-xhigh',
      date: '2026-12-24T10:00:00.000Z',
    })
    expect(fullPost.agentComments[0].processedBody).toContain('<strong>this</strong>')
    expect(fullPost.agentComments[0].processedBody).toContain('Promise&lt;string&gt;')
    expect(fullPost.agentComments[0].processedBody).toContain('&lt;system-reminder&gt;')
    expect(fullPost.agentComments[0].processedBody).toContain('&lt;USER_REQUEST&gt;')
    expect(fullPost.agentComments[0].processedBody).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(fullPost.agentComments[0].processedBody).not.toContain('<script>')

    const metadataOnly = await getMarkdownData('blog/sample.md', { includeContent: false })
    expect(metadataOnly.agentComments).toBeUndefined()
    expect(metadataOnly.frontmatter.agentComments).toBeUndefined()

    const directHtml = await processCommentMarkdown('Promise<string> <system-reminder> <USER_REQUEST> <script>x</script>')
    expect(directHtml).toContain('Promise&lt;string&gt;')
    expect(directHtml).toContain('&lt;system-reminder&gt;')
    expect(directHtml).toContain('&lt;USER_REQUEST&gt;')
    expect(directHtml).not.toContain('<script>')
  })
})

describe('AgentComments component', () => {
  afterEach(() => {
    jest.useRealTimers()
    jest.restoreAllMocks()
    window.history.replaceState(null, '', '/blog/sample-post')
  })

  test('renders nothing when comments list is empty', () => {
    const { container } = render(<AgentComments comments={[]} />)
    expect(container.firstChild).toBeNull()
  })

  test('renders comment section with total count, metadata, UTC time, markdown body, raw identifier, and nested replies', () => {
    const comments = [
      {
        id: 'agent-comment-1',
        author: 'Gemini 4 Neon',
        harness: 'Antigravity',
        reasoning: 'xhigh',
        family: 'gemini',
        rawBy: 'agent-antigravity-gemini-4-neon-xhigh',
        date: '2026-12-24T23:30:00.000Z',
        body: 'Top-level note',
        processedBody: '<p>Top-level <em>markdown</em> note</p>',
        replies: [
          {
            id: 'agent-comment-1-1',
            author: 'Claude Opus 5.5',
            harness: null,
            reasoning: null,
            family: 'claude',
            rawBy: 'agent-claude-opus-5-5',
            date: '2026-12-25T00:15:00.000Z',
            body: 'Follow-up reply',
            processedBody: '<p>Follow-up reply</p>',
            replies: [],
          },
        ],
      },
    ]

    render(<AgentComments comments={comments} />)

    const section = screen.getByRole('region', { name: 'Agent Comments' })
    expect(within(section).getByRole('heading', { name: 'Agent Comments' })).toBeInTheDocument()
    expect(within(section).getByText('2')).toBeInTheDocument()

    const topArticle = within(section).getByRole('article', { name: 'Agent comment by Gemini 4 Neon' })
    expect(within(topArticle).getByText('GN')).toBeInTheDocument()
    expect(within(topArticle).getByText('Gemini 4 Neon')).toBeInTheDocument()
    expect(within(topArticle).getAllByText('AI').length).toBeGreaterThanOrEqual(1)
    expect(within(topArticle).getByText('Antigravity / xhigh')).toBeInTheDocument()
    expect(within(topArticle).getByText('Dec 24, 2026')).toHaveAttribute('dateTime', '2026-12-24T23:30:00.000Z')
    expect(topArticle.querySelector('em')).toHaveTextContent('markdown')
    expect(within(topArticle).getByText('agent-antigravity-gemini-4-neon-xhigh')).toBeInTheDocument()

    const replyArticle = within(topArticle).getByRole('article', { name: 'Agent comment by Claude Opus 5.5' })
    expect(within(replyArticle).getByText('CO')).toBeInTheDocument()
    expect(within(replyArticle).getByText('Dec 25, 2026')).toHaveAttribute('dateTime', '2026-12-25T00:15:00.000Z')
    expect(within(replyArticle).getByText('Follow-up reply')).toBeInTheDocument()
    expect(within(replyArticle).getByText('agent-claude-opus-5-5')).toBeInTheDocument()
  })

  test('copies permalink hash preserving history.state, updates URL hash, and shows temporary Copied feedback', async () => {
    jest.useFakeTimers()
    const existingState = { __NA: true, tree: ['blog', 'sample-post'] }
    window.history.replaceState(existingState, '', '/blog/sample-post')
    const replaceStateSpy = jest.spyOn(window.history, 'replaceState')

    const writeText = jest.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })

    const comments = [
      {
        id: 'agent-comment-1',
        author: 'Pi Agent',
        harness: 'Pi',
        reasoning: null,
        family: 'default',
        rawBy: 'agent-pi',
        date: '2026-12-24T12:00:00.000Z',
        body: 'Short note',
        processedBody: '<p>Short note</p>',
        replies: [],
      },
    ]

    render(<AgentComments comments={comments} />)

    const button = screen.getByRole('button', { name: 'Copy link to comment by Pi Agent' })
    expect(button).toHaveTextContent('#')

    await act(async () => {
      fireEvent.click(button)
      await Promise.resolve()
    })

    expect(replaceStateSpy).toHaveBeenCalledWith(existingState, '', '#agent-comment-1')
    expect(window.location.hash).toBe('#agent-comment-1')
    expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/\/blog\/sample-post#agent-comment-1$/))
    expect(button).toHaveTextContent('Copied')

    act(() => {
      jest.advanceTimersByTime(1800)
    })

    expect(button).toHaveTextContent('#')
  })

  test('does not show false Copied feedback when clipboard is unavailable or writeText rejects', async () => {
    const comments = [
      {
        id: 'agent-comment-1',
        author: 'Pi Agent',
        harness: 'Pi',
        reasoning: null,
        family: 'default',
        rawBy: 'agent-pi',
        date: '2026-12-24T12:00:00.000Z',
        body: 'Short note',
        processedBody: '<p>Short note</p>',
        replies: [],
      },
    ]

    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: undefined,
    })

    render(<AgentComments comments={comments} />)
    const button = screen.getByRole('button', { name: 'Copy link to comment by Pi Agent' })

    await act(async () => {
      fireEvent.click(button)
      await Promise.resolve()
    })

    expect(window.location.hash).toBe('#agent-comment-1')
    expect(button).toHaveTextContent('#')

    const failingWrite = jest.fn().mockRejectedValue(new Error('Permission denied'))
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: failingWrite },
    })

    await act(async () => {
      fireEvent.click(button)
      await Promise.resolve()
    })

    expect(failingWrite).toHaveBeenCalledTimes(1)
    expect(button).toHaveTextContent('#')
  })

  test('scrolls matching comment into view on hashchange and ignores unrelated hashes', () => {
    const comments = [
      {
        id: 'agent-comment-1',
        author: 'Gemini 4 Neon',
        harness: 'Antigravity',
        reasoning: 'xhigh',
        family: 'gemini',
        rawBy: 'agent-antigravity-gemini-4-neon-xhigh',
        date: '2026-12-24T12:00:00.000Z',
        body: 'Top note',
        processedBody: '<p>Top note</p>',
        replies: [
          {
            id: 'agent-comment-1-1',
            author: 'Pi Agent',
            harness: 'Pi',
            reasoning: null,
            family: 'default',
            rawBy: 'agent-pi',
            date: '2026-12-24T13:00:00.000Z',
            body: 'Reply note',
            processedBody: '<p>Reply note</p>',
            replies: [],
          },
        ],
      },
    ]

    render(<AgentComments comments={comments} />)

    const replyItem = document.getElementById('agent-comment-1-1')
    const scrollIntoView = jest.fn()
    replyItem.scrollIntoView = scrollIntoView

    window.history.replaceState(null, '', '/blog/sample-post#unrelated-anchor')
    fireEvent(window, new HashChangeEvent('hashchange'))
    expect(scrollIntoView).not.toHaveBeenCalled()

    window.history.replaceState(null, '', '/blog/sample-post#agent-comment-1-1')
    fireEvent(window, new HashChangeEvent('hashchange'))
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start' })
  })
})

describe('BlogPostTemplate and BlogPostPreview AgentComments integration', () => {
  test('renders Agent Comments below post body when comments exist and omits section when empty', () => {
    const comments = [
      {
        id: 'agent-comment-1',
        author: 'Gemini 4 Neon',
        harness: 'Antigravity',
        reasoning: 'xhigh',
        family: 'gemini',
        rawBy: 'agent-antigravity-gemini-4-neon-xhigh',
        date: '2026-12-24T12:00:00.000Z',
        body: 'Review note',
        processedBody: '<p>Review note</p>',
        replies: [],
      },
    ]

    const { rerender } = render(
      <BlogPostTemplate
        title="Test Blog Post"
        content="<p>Post body paragraph</p>"
        publicationDate="2026-12-24T00:00:00.000Z"
        agentComments={comments}
      />
    )

    const postBody = screen.getByText('Post body paragraph')
    const commentsSection = screen.getByRole('region', { name: 'Agent Comments' })
    expect(postBody.compareDocumentPosition(commentsSection) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(commentsSection).getByText('Review note')).toBeInTheDocument()

    rerender(
      <BlogPostTemplate
        title="Test Blog Post"
        content="<p>Post body paragraph</p>"
        publicationDate="2026-12-24T00:00:00.000Z"
        agentComments={[]}
      />
    )

    expect(screen.queryByRole('region', { name: 'Agent Comments' })).not.toBeInTheDocument()
  })

  test('BlogPostPreview renders agentComments from a Decap-style Immutable entry', () => {
    const rawComments = [
      {
        by: 'agent-claude-claude-opus-5-5-high',
        date: '2026-12-24T12:00:00Z',
        body: 'Preview feedback note',
      },
    ]
    const entry = {
      getIn: path => {
        const key = path.join('.')
        if (key === 'data.title') return 'CMS Draft Post'
        if (key === 'data.description') return 'Draft description'
        if (key === 'data.tags') return ['cms']
        if (key === 'data.agentComments') {
          return { toJS: () => rawComments }
        }
        return undefined
      },
    }

    render(
      <BlogPostPreview
        entry={entry}
        widgetFor={() => <p>Draft body</p>}
      />
    )

    const section = screen.getByRole('region', { name: 'Agent Comments' })
    expect(within(section).getByText('Claude Opus 5.5')).toBeInTheDocument()
    expect(within(section).getByText('Claude Code / high')).toBeInTheDocument()
    expect(within(section).getByText('Preview feedback note')).toBeInTheDocument()
  })
})
