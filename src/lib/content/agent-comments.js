const HARNESS_PREFIXES = [
  ['deepseek-harness', 'DeepSeek Harness'],
  ['antigravity', 'Antigravity'],
  ['claude', 'Claude Code'],
  ['codex', 'Codex'],
  ['agy', 'Antigravity'],
  ['dsh', 'DeepSeek Harness'],
  ['pi', 'Pi'],
]

const REASONING_LEVELS = new Set(['minimal', 'low', 'medium', 'high', 'xhigh', 'max'])

const CLAUDE_MODEL_TIERS = new Set(['opus', 'sonnet', 'haiku', 'fable', 'mythos'])

const TOKEN_DISPLAY = {
  ai: 'AI',
  astra: 'Astra',
  carbon: 'Carbon',
  claude: 'Claude',
  deepseek: 'DeepSeek',
  fable: 'Fable',
  flash: 'Flash',
  gemini: 'Gemini',
  gpt: 'GPT',
  haiku: 'Haiku',
  helium: 'Helium',
  hydrogen: 'Hydrogen',
  llm: 'LLM',
  max: 'Max',
  mini: 'Mini',
  mythos: 'Mythos',
  neon: 'Neon',
  openai: 'OpenAI',
  opus: 'Opus',
  pro: 'Pro',
  qwen: 'Qwen',
  sol: 'Sol',
  sonnet: 'Sonnet',
  terra: 'Terra',
}

function formatModelTokens(tokens) {
  const merged = []
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i]
    const next = tokens[i + 1]
    if (/^\d+$/.test(token) && next && /^\d+$/.test(next)) {
      merged.push(`${token}.${next}`)
      i += 1
      continue
    }
    if (/^v\d+$/i.test(token)) {
      merged.push(token.toUpperCase())
      continue
    }
    const lower = token.toLowerCase()
    if (TOKEN_DISPLAY[lower]) {
      merged.push(TOKEN_DISPLAY[lower])
    } else if (/^[a-z]/.test(token)) {
      merged.push(token[0].toUpperCase() + token.slice(1))
    } else {
      merged.push(token)
    }
  }
  return merged.join(' ')
}

export function inferModelFamily(text = '') {
  const lower = String(text).toLowerCase()
  if (lower.includes('gemini') || lower.includes('neon') || lower.includes('carbon') || lower.includes('helium')) {
    return 'gemini'
  }
  if (lower.includes('claude') || lower.includes('opus') || lower.includes('sonnet') || lower.includes('fable') || lower.includes('haiku')) {
    return 'claude'
  }
  if (lower.includes('gpt') || lower.includes('codex') || lower.includes('openai')) {
    return 'openai'
  }
  if (lower.includes('deepseek')) {
    return 'deepseek'
  }
  return 'default'
}

/**
 * Parse agent author identifiers like `agent-antigravity-gemini-4-neon-xhigh`
 * into display metadata without guessing omitted parts.
 */
export function parseAgentAuthor(rawBy) {
  if (typeof rawBy !== 'string' || !rawBy.trim()) {
    return {
      author: 'AI Agent',
      harness: null,
      model: null,
      reasoning: null,
      family: 'default',
      rawBy: null,
    }
  }

  const trimmed = rawBy.trim()
  const withoutPrefix = trimmed.startsWith('agent-') ? trimmed.slice('agent-'.length) : trimmed
  let remainder = withoutPrefix
  let harness = null

  for (const [prefix, label] of HARNESS_PREFIXES) {
    if (remainder === prefix) {
      harness = label
      remainder = ''
      break
    }
    if (remainder.startsWith(`${prefix}-`)) {
      const after = remainder.slice(prefix.length + 1)
      // `agent-claude-opus-5-5` omits the harness slot; only treat `claude-` as harness
      // when followed by another vendor prefix (e.g. `claude-claude-opus-5-5`).
      if (prefix === 'claude' && CLAUDE_MODEL_TIERS.has(after.split('-')[0])) {
        break
      }
      harness = label
      remainder = after
      break
    }
  }

  const tokens = remainder ? remainder.split('-').filter(Boolean) : []
  let reasoning = null
  if (tokens.length > 1 && REASONING_LEVELS.has(tokens[tokens.length - 1].toLowerCase())) {
    reasoning = tokens.pop().toLowerCase()
  }

  const model = tokens.length > 0 ? formatModelTokens(tokens) : null
  const author = model || (harness ? `${harness} Agent` : 'AI Agent')
  const family = inferModelFamily(`${model || ''} ${trimmed}`)

  return {
    author,
    harness,
    model,
    reasoning,
    family,
    rawBy: trimmed,
  }
}

export function getAgentMonogram(author = '') {
  const words = String(author)
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)

  if (words.length === 0) return 'AI'
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()

  const alphaWords = words.filter(word => /[a-zA-Z]/.test(word))
  if (alphaWords.length >= 2) {
    return (alphaWords[0][0] + alphaWords[alphaWords.length - 1][0]).toUpperCase()
  }
  return (words[0][0] + words[1][0]).toUpperCase()
}

export function countAgentComments(comments) {
  if (!Array.isArray(comments)) return 0
  return comments.reduce(
    (sum, item) => sum + 1 + countAgentComments(item?.replies),
    0
  )
}

function normalizeDate(value) {
  if (!value) return null
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString()
  }
  const str = String(value).trim()
  if (!str) return null
  const parsed = new Date(str)
  return Number.isNaN(parsed.getTime()) ? str : parsed.toISOString()
}

export async function normalizeAgentComments(rawComments, renderMarkdown, idPrefix = 'agent-comment') {
  if (!Array.isArray(rawComments) || rawComments.length === 0) {
    return []
  }

  const normalized = []
  let seq = 0

  for (const item of rawComments) {
    if (!item || typeof item !== 'object') continue
    const body = typeof item.body === 'string' ? item.body.trim() : ''
    if (!body) continue

    seq += 1
    const id = typeof item.id === 'string' && item.id.trim()
      ? item.id.trim()
      : `${idPrefix}-${seq}`
    const parsed = parseAgentAuthor(item.by)
    const author = (typeof item.author === 'string' && item.author.trim()) || parsed.author
    const model = (typeof item.model === 'string' && item.model.trim()) || parsed.model
    const harness = (typeof item.harness === 'string' && item.harness.trim()) || parsed.harness
    const reasoning = (typeof item.reasoning === 'string' && item.reasoning.trim()) || parsed.reasoning
    const family = (typeof item.family === 'string' && item.family.trim())
      || inferModelFamily(`${author} ${model || ''} ${parsed.rawBy || ''}`)
    const processedBody = renderMarkdown ? await renderMarkdown(body) : body
    const replies = Array.isArray(item.replies)
      ? await normalizeAgentComments(item.replies, renderMarkdown, id)
      : []

    normalized.push({
      id,
      author,
      model,
      harness,
      reasoning,
      family,
      rawBy: parsed.rawBy,
      date: normalizeDate(item.date),
      body,
      processedBody,
      replies,
    })
  }

  return normalized
}
