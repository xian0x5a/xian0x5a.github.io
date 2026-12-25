import React from 'react'
import fs from 'fs'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import '@testing-library/jest-dom'

// `remark` and its unified plugins are ESM-only in node_modules, which Jest's CJS
// transform cannot parse directly. Provide a minimal in-memory fake for those external
// packages so `src/lib/content/markdown.js` and `src/lib/content/content.js` run unmocked.
jest.mock('remark', () => ({
  remark: () => {
    const chain = {
      use: () => chain,
      process: async input => ({
        toString: () =>
          `<p>${String(input).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')}</p>`,
      }),
    }
    return chain
  },
}))
jest.mock('remark-gfm', () => () => {})
jest.mock('remark-rehype', () => () => {})
jest.mock('rehype-prism-plus', () => () => {})
jest.mock('rehype-raw', () => () => {})
jest.mock('rehype-stringify', () => () => {})

import {
  countAgentComments,
  getAgentMonogram,
  normalizeAgentComments,
  parseAgentAuthor,
} from '@/lib/content/agent-comments'
import { getMarkdownData } from '@/lib/content/content'
import AgentComments from '@/components/blog/agent-comments'
import { BlogPostTemplate } from '@/templates/blog-post-template'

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
        rawBy: 'agent-claude-opus-5-5',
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

describe('normalizeAgentComments, countAgentComments, and getAgentMonogram', () => {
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

  test('computes deterministic monograms and counts empty inputs as zero', () => {
    expect(getAgentMonogram('Gemini 4 Neon')).toBe('GN')
    expect(getAgentMonogram('Pi')).toBe('PI')
    expect(getAgentMonogram('')).toBe('AI')
    expect(countAgentComments([])).toBe(0)
    expect(countAgentComments(null)).toBe(0)
  })
})

describe('getMarkdownData agentComments pipeline', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  test('populates normalized agentComments when includeContent is true and omits them when false', async () => {
    const markdownFixture = [
      '---',
      'title: Sample Post',
      'date: 2026-12-24',
      'agentComments:',
      '  - by: agent-antigravity-gemini-4-neon-xhigh',
      '    date: 2026-12-24T10:00:00Z',
      '    body: "Check **this** edge case."',
      '---',
      '',
      'Post body content.',
    ].join('\n')

    jest.spyOn(fs, 'readFileSync').mockReturnValue(markdownFixture)

    const fullPost = await getMarkdownData('blog/sample.md', { includeContent: true })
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

    const metadataOnly = await getMarkdownData('blog/sample.md', { includeContent: false })
    expect(metadataOnly.agentComments).toBeUndefined()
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

  test('copies permalink hash to clipboard, updates URL hash, and shows temporary Copied feedback', async () => {
    jest.useFakeTimers()
    window.history.replaceState(null, '', '/blog/sample-post')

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

    expect(window.location.hash).toBe('#agent-comment-1')
    expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/\/blog\/sample-post#agent-comment-1$/))
    expect(button).toHaveTextContent('Copied')

    act(() => {
      jest.advanceTimersByTime(1800)
    })

    expect(button).toHaveTextContent('#')
  })
})

describe('BlogPostTemplate AgentComments integration', () => {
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
})
