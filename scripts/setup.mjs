// Creates .dev.vars with fresh random keys for running the shop on this computer.
import { randomBytes } from 'node:crypto'
import { existsSync, writeFileSync } from 'node:fs'

if (existsSync('.dev.vars')) {
  console.log('.dev.vars already exists, keeping it.')
} else {
  const key = () => randomBytes(24).toString('base64url')
  writeFileSync('.dev.vars', `ADMIN_KEY=${key()}\nSESSION_KEY=${key()}\n`)
  console.log('Created .dev.vars. ADMIN_KEY in that file signs you in at /admin.')
}
