export type CsvCellValue = string | number | boolean | Date | null | undefined

export interface CsvColumn<T> {
  header: string
  accessor: (row: T) => CsvCellValue
}

export interface CreateCsvStreamOptions<T> {
  columns: readonly CsvColumn<T>[]
  rows: Iterable<T> | AsyncIterable<T>
  bom?: boolean
}

export interface CreateCsvResponseOptions<T> extends CreateCsvStreamOptions<T> {
  filename: string
  headers?: HeadersInit
  status?: number
}

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/
const UTF8_BOM = '\uFEFF'
const encoder = new TextEncoder()

export function escapeCsvCell(value: CsvCellValue): string {
  if (value === null || value === undefined) {
    return ''
  }

  let raw = value instanceof Date ? value.toISOString() : String(value)

  if (typeof value === 'string' && FORMULA_PREFIX_RE.test(raw)) {
    raw = `'${raw}`
  }

  if (/[",\r\n]/.test(raw)) {
    return `"${raw.replaceAll('"', '""')}"`
  }

  return raw
}

function formatCsvRow(cells: readonly CsvCellValue[]): string {
  return `${cells.map(escapeCsvCell).join(',')}\r\n`
}

function toIterator<T>(
  rows: Iterable<T> | AsyncIterable<T>,
): Iterator<T> | AsyncIterator<T> {
  if (Symbol.asyncIterator in rows) {
    return rows[Symbol.asyncIterator]()
  }
  return rows[Symbol.iterator]()
}

export function createCsvStream<T>(
  options: CreateCsvStreamOptions<T>,
): ReadableStream<Uint8Array> {
  const { columns, rows, bom = true } = options
  let iterator: Iterator<T> | AsyncIterator<T> | null = null
  let headerSent = false

  return new ReadableStream<Uint8Array>({
    start() {
      iterator = toIterator(rows)
    },
    async pull(controller) {
      try {
        if (!headerSent) {
          headerSent = true
          const headerLine = formatCsvRow(
            columns.map((column) => column.header),
          )
          const prefix = bom ? `${UTF8_BOM}${headerLine}` : headerLine
          controller.enqueue(encoder.encode(prefix))
          return
        }

        if (!iterator) {
          controller.close()
          return
        }

        const next = await iterator.next()
        if (next.done) {
          controller.close()
          return
        }

        const line = formatCsvRow(
          columns.map((column) => column.accessor(next.value)),
        )
        controller.enqueue(encoder.encode(line))
      } catch (error) {
        controller.error(error)
      }
    },
    async cancel() {
      if (iterator?.return) {
        await iterator.return()
      }
    },
  })
}

function sanitizeFilename(filename: string): string {
  const cleaned = Array.from(filename, (char) => {
    const code = char.charCodeAt(0)
    if (
      code < 0x20 ||
      code === 0x7f ||
      char === '"' ||
      char === '\\' ||
      char === '/' ||
      char === ';'
    ) {
      return '_'
    }
    return char
  })
    .join('')
    .trim()

  if (!cleaned) {
    return 'export.csv'
  }

  return cleaned.toLowerCase().endsWith('.csv') ? cleaned : `${cleaned}.csv`
}

export function createCsvResponse<T>(
  options: CreateCsvResponseOptions<T>,
): Response {
  const {
    filename,
    headers: customHeaders,
    status = 200,
    ...streamOptions
  } = options
  const stream = createCsvStream(streamOptions)
  const headers = new Headers(customHeaders)
  headers.set('Content-Type', 'text/csv; charset=utf-8')
  headers.set(
    'Content-Disposition',
    `attachment; filename="${sanitizeFilename(filename)}"`,
  )
  headers.set('Cache-Control', 'no-store')

  return new Response(stream, { status, headers })
}
