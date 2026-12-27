// Creates .dev.vars, the private settings for running the shop on this computer.
import { existsSync, writeFileSync } from 'node:fs'

if (existsSync('.dev.vars')) {
  console.log('.dev.vars already exists, keeping it.')
} else {
  writeFileSync('.dev.vars', 'ADMIN_EMAIL=\nSUPABASE_KEY=\n')
  console.log('Created .dev.vars. Fill in both lines to use /admin on this computer.')
}
