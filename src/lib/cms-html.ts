import sanitizeHtml from 'sanitize-html'

const CMS_ALLOWED_TAGS = [
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'p',
  'br',
  'hr',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'del',
  'code',
  'pre',
  'blockquote',
  'ul',
  'ol',
  'li',
  'a',
  'img',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'span',
  'div',
]

export function sanitizeCmsHtml(dirtyHtml: string): string {
  if (!dirtyHtml) {
    return ''
  }

  return sanitizeHtml(dirtyHtml, {
    allowedTags: CMS_ALLOWED_TAGS,
    allowedAttributes: {
      a: ['href', 'target', 'rel', 'title'],
      img: ['src', 'alt', 'title', 'width', 'height'],
      code: ['class'],
      pre: ['class', 'data-language'],
      th: ['colspan', 'rowspan'],
      td: ['colspan', 'rowspan'],
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowedSchemesByTag: {
      img: ['http', 'https'],
      a: ['http', 'https', 'mailto'],
    },
    allowProtocolRelative: false,
    transformTags: {
      a: (tagName, attribs) => {
        if (attribs.target === '_blank') {
          return {
            tagName,
            attribs: {
              ...attribs,
              rel: 'noopener noreferrer',
            },
          }
        }
        return { tagName, attribs }
      },
    },
  })
}

export function extractPlainTextFromHtml(html: string): string {
  if (!html) {
    return ''
  }
  const stripped = sanitizeHtml(html, {
    allowedTags: [],
    allowedAttributes: {},
  })
  return stripped.replace(/\s+/g, ' ').trim()
}
