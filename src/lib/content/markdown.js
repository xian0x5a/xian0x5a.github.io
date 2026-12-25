import { remark } from 'remark'
import remarkGfm from 'remark-gfm'
import remarkRehype from 'remark-rehype'
import rehypePrismPlus from 'rehype-prism-plus'
import rehypeRaw from 'rehype-raw'
import rehypeStringify from 'rehype-stringify'

const processor = remark()
  .use(remarkGfm)
  .use(remarkRehype, { allowDangerousHtml: true })
  .use(rehypeRaw)
  .use(rehypePrismPlus, {
    showLineNumbers: true,
    ignoreMissing: true
  })
  .use(rehypeStringify)

// Agent comments disable CommonMark htmlFlow/htmlText so angle-bracket tokens
// like `Promise<string>`, `<system-reminder>`, or `<script>` are escaped as text
// rather than silently dropped or parsed as raw HTML, while GFM markdown and
// `<https://...>` autolinks still render.
const commentProcessor = remark()
  .data('micromarkExtensions', [{ disable: { null: ['htmlFlow', 'htmlText'] } }])
  .use(remarkGfm)
  .use(remarkRehype)
  .use(rehypePrismPlus, {
    showLineNumbers: false,
    ignoreMissing: true
  })
  .use(rehypeStringify)

export async function processMarkdown(markdown) {
  const result = await processor.process(markdown)
  return result.toString()
}

export async function processCommentMarkdown(markdown) {
  const result = await commentProcessor.process(markdown)
  return result.toString()
}

export default processMarkdown
