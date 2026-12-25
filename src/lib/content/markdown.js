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

// Agent comments disallow raw HTML so angle-bracket tokens like <USER_REQUEST>
// stay safely escaped while standard GFM markdown still renders.
const commentProcessor = remark()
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
