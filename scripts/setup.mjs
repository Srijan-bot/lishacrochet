// Creates .dev.vars, the private settings for running the shop on this computer.
import { existsSync, writeFileSync } from 'node:fs'

if (existsSync('.dev.vars')) {
  console.log('.dev.vars already exists, keeping it.')
} else {
  writeFileSync('.dev.vars', 'ADMIN_EMAIL=\nSUPABASE_KEY=\nGOOGLE_CLIENT_ID=\nGOOGLE_CLIENT_SECRET=\n')
  console.log('Created .dev.vars. Fill in the first two lines to use /admin on this computer, and the Google lines to try buyer accounts.')
}
