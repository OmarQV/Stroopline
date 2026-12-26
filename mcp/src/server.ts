/** Serves the tools over stdio. Whoever starts it reads the answers on stdout, so nothing else may write there. */
import { serveStdio } from '@modelcontextprotocol/server/stdio'
import { createServer } from './tools.ts'

serveStdio(() => createServer())
console.error('Stroopline is ready for an MCP client')
