import { describe, expect, it } from 'vitest'

import { createCsvResponse, createCsvStream, escapeCsvCell } from '#/lib/csv'

async function readStreamBytes(
  stream: ReadableStream<Uint8Array>,
): Promise<Uint8Array> {
  const reader = stream.getReader()
  const chunks: Uint8Array[] = []
  let readResult = await reader.read()
  while (!readResult.done) {
    chunks.push(readResult.value)
    readResult = await reader.read()
  }
  const totalLength = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0)
  const result = new Uint8Array(totalLength)
  let offset = 0
  for (const chunk of chunks) {
    result.set(chunk, offset)
    offset += chunk.byteLength
  }
  return result
}

describe('escapeCsvCell', () => {
  it('formats plain values and empty values', () => {
    expect(escapeCsvCell('alice')).toBe('alice')
    expect(escapeCsvCell(42)).toBe('42')
    expect(escapeCsvCell(true)).toBe('true')
    expect(escapeCsvCell(null)).toBe('')
    expect(escapeCsvCell(undefined)).toBe('')
    expect(escapeCsvCell(new Date('2026-01-15T08:30:00.000Z'))).toBe(
      '2026-01-15T08:30:00.000Z',
    )
  })

  it('quotes and escapes cells containing commas, double quotes, or newlines', () => {
    expect(escapeCsvCell('a,b')).toBe('"a,b"')
    expect(escapeCsvCell('say "hi"')).toBe('"say ""hi"""')
    expect(escapeCsvCell('line1\nline2')).toBe('"line1\nline2"')
    expect(escapeCsvCell('line1\r\nline2')).toBe('"line1\r\nline2"')
    expect(escapeCsvCell('line1\rline2')).toBe('"line1\rline2"')
  })

  it('neutralizes string values starting with formula injection prefixes', () => {
    expect(escapeCsvCell('=1+1')).toBe("'=1+1")
    expect(escapeCsvCell('+cmd|calc')).toBe("'+cmd|calc")
    expect(escapeCsvCell('-2+3')).toBe("'-2+3")
    expect(escapeCsvCell('@SUM(A1)')).toBe("'@SUM(A1)")
    expect(escapeCsvCell('\t1+1')).toBe("'\t1+1")
    expect(escapeCsvCell('\r1+1')).toBe('"\'\r1+1"')
    expect(escapeCsvCell('=SUM(A1,B1)')).toBe('"\'=SUM(A1,B1)"')
    expect(escapeCsvCell(-42)).toBe('-42')
  })
})

describe('createCsvStream', () => {
  it('prepends UTF-8 BOM and streams header and rows', async () => {
    const stream = createCsvStream({
      columns: [
        {
          header: '姓名',
          accessor: (row: { name: string; note: string }) => row.name,
        },
        {
          header: '备注',
          accessor: (row: { name: string; note: string }) => row.note,
        },
      ],
      rows: [
        { name: '张三', note: 'hello, world' },
        { name: '=1+1', note: 'line1\nline2' },
      ],
    })

    const bytes = await readStreamBytes(stream)
    expect(Array.from(bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf])

    const text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes)
    expect(text).toBe(
      '\uFEFF姓名,备注\r\n张三,"hello, world"\r\n\'=1+1,"line1\nline2"\r\n',
    )
  })

  it('streams async iterables in chunks and supports empty rows and bom: false', async () => {
    async function* generateRows() {
      yield { id: 1 }
      yield { id: 2 }
    }

    const stream = createCsvStream({
      columns: [{ header: 'ID', accessor: (row: { id: number }) => row.id }],
      rows: generateRows(),
      bom: false,
    })

    const reader = stream.getReader()
    const chunks: string[] = []
    const decoder = new TextDecoder('utf-8', { ignoreBOM: true })
    let result = await reader.read()
    while (!result.done) {
      chunks.push(decoder.decode(result.value))
      result = await reader.read()
    }

    expect(chunks).toEqual(['ID\r\n', '1\r\n', '2\r\n'])

    const emptyStream = createCsvStream({
      columns: [{ header: 'ID', accessor: (row: { id: number }) => row.id }],
      rows: [],
    })
    const emptyText = new TextDecoder('utf-8', { ignoreBOM: true }).decode(
      await readStreamBytes(emptyStream),
    )
    expect(emptyText).toBe('\uFEFFID\r\n')
  })
})

describe('createCsvResponse', () => {
  it('returns a streaming Response with CSV headers and sanitized filename', async () => {
    const response = createCsvResponse({
      filename: 'users"export\r\n;../2026.csv',
      columns: [
        { header: 'Name', accessor: (row: { name: string }) => row.name },
      ],
      rows: [{ name: 'Alice' }],
    })

    expect(response.status).toBe(200)
    expect(response.headers.get('Content-Type')).toBe('text/csv; charset=utf-8')
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    const disposition = response.headers.get('Content-Disposition')
    expect(disposition).toMatch(/^attachment; filename="[^"\r\n;/\\]+"$/)
    expect(disposition).not.toContain('\r')
    expect(disposition).not.toContain('\n')

    const bytes = new Uint8Array(await response.arrayBuffer())
    expect(Array.from(bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf])
    expect(new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes)).toBe(
      '\uFEFFName\r\nAlice\r\n',
    )
  })
})
