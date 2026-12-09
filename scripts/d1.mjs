import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { config as loadDotenv } from 'dotenv'

const LOCAL_D1_FALLBACK_ID = '00000000-0000-4000-8000-000000000001'

loadDotenv({ path: ['.env.local', '.env'], quiet: true })

const cfBin = resolve(process.cwd(), 'node_modules/.bin/cf')
const dbName = process.env.CLOUDFLARE_D1_DATABASE_NAME || 'flash-db'

function runCf(args, capture = false) {
  return spawnSync(cfBin, args, {
    stdio: capture ? ['inherit', 'pipe', 'pipe'] : 'inherit',
    encoding: 'utf8',
  })
}

function resolveRemoteDatabaseId() {
  const result = runCf(['d1', 'list', '--name', dbName], true)
  if (result.status !== 0) {
    console.error(result.stderr || `无法获取远程 D1 数据库 "${dbName}" 的 ID。`)
    process.exit(result.status ?? 1)
  }

  try {
    const list = JSON.parse(result.stdout)
    const matched = Array.isArray(list)
      ? list.find((item) => item?.name === dbName)
      : undefined
    if (matched?.uuid) {
      return matched.uuid
    }
  } catch {
    // Fall through to unified guidance below.
  }

  console.error(
    `未找到名为 "${dbName}" 的远程 D1 数据库。请先运行 pnpm db:d1:create，或在 .env.local 中设置 CLOUDFLARE_D1_DATABASE_ID。`,
  )
  process.exit(1)
}

function resolveDatabaseId(isLocal) {
  if (process.env.CLOUDFLARE_D1_DATABASE_ID) {
    return process.env.CLOUDFLARE_D1_DATABASE_ID
  }
  if (isLocal) {
    return LOCAL_D1_FALLBACK_ID
  }
  return resolveRemoteDatabaseId()
}

const [, , command, ...restArgs] = process.argv
const isLocal = restArgs.includes('--local')
const positionalArgs = restArgs.filter(
  (arg) => arg !== '--local' && arg !== '--',
)

if (command === 'create') {
  const result = runCf(['d1', 'create', '--name', dbName, ...positionalArgs])
  process.exit(result.status ?? 0)
}

if (command === 'migrate') {
  const migrationsDir = resolve(process.cwd(), 'drizzle')
  if (!existsSync(migrationsDir)) {
    console.error(
      '未找到 ./drizzle 迁移目录，请先运行 `pnpm db:generate` 生成 SQL 迁移文件。',
    )
    process.exit(1)
  }

  const databaseId = resolveDatabaseId(isLocal)
  const result = runCf([
    'd1',
    'migrations',
    'apply',
    databaseId,
    ...(isLocal ? ['--local'] : []),
    '--dir',
    './drizzle',
    ...positionalArgs,
  ])
  process.exit(result.status ?? 0)
}

if (command === 'sql') {
  const sql = positionalArgs.join(' ').trim()
  if (!sql) {
    console.error(
      '请提供 SQL 语句，例如: pnpm db:d1:sql:local -- "SELECT * FROM todos;"',
    )
    process.exit(1)
  }

  const databaseId = resolveDatabaseId(isLocal)
  const subcommand = isLocal ? 'raw' : 'query'
  const result = runCf([
    'd1',
    subcommand,
    databaseId,
    ...(isLocal ? ['--local'] : []),
    '--sql',
    sql,
  ])
  process.exit(result.status ?? 0)
}

console.error(
  '未知子命令。可用命令: create | migrate [--local] | sql [--local] "<SQL>"',
)
process.exit(1)
