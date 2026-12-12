import fs from 'fs'
import { createRequire } from 'module'
const require = createRequire(import.meta.url)
const HTMLtoJSX = require('htmltojsx')
const dir = '/tmp/st/html', outDir = '/tmp/kb/frontend/src/screens'
fs.mkdirSync(outDir, { recursive: true })
const map = {
  'T1.html': 'Dashboard', 'T02 Billing (POS).html': 'Billing', 'T03 Bill preview & share.html': 'BillPreview',
  'T04 Bills history.html': 'BillsHistory', 'T05 Inventory (stock list).html': 'Inventory', 'T6.html': 'ItemForm',
  'T07 Customers & Udhaar (khata).html': 'Customers', 'T08 Reports & P&L.html': 'Reports', 'T09 Automation centre.html': 'Automation',
  'T10 Import CSV.html': 'ImportCsv', 'T11.html': 'More',
  'M Onboarding 1 - Billing in 10 seconds.html': 'Onboarding1', 'M Onboarding 2 - Know your real profit.html': 'Onboarding2',
  'M Onboarding 3 - Your shop runs on autopilot.html': 'Onboarding3', 'M Login - Business Manager.html': 'Login',
  'M Shop Setup Wizard - Business Manager.html': 'ShopSetup', 'M Token Management - Sharma Garments.html': 'Tokens',
  'M TV Display - Token Queue.html': 'TokenTv', 'M Purchases _ Suppliers - Sharma Garments.html': 'Purchases',
  'M Expenses - Sharma Garments.html': 'Expenses', 'M Staff - Sharma Garments.html': 'Staff', 'M Staff Detail - Sharma Garments.html': 'StaffDetail',
  'M Permissions - Sharma Garments.html': 'Permissions', 'M Customer Detail - Rakesh Jain.html': 'CustomerDetail',
  'M Offers - Sharma Garments.html': 'Offers', 'M Create Offer - Sharma Garments.html': 'CreateOffer', 'M Plans - Business Manager.html': 'Plans',
}
const styles = new Set(), configs = {}
for (const [file, name] of Object.entries(map)) {
  let h = fs.readFileSync(`${dir}/${file}`, 'utf8')
  for (const m of h.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) styles.add(m[1].trim())
  let body = h.match(/<body([^>]*)>([\s\S]*)<\/body>/)
  const bodyClass = (body[1].match(/class="([^"]*)"/) || [])[1] || ''
  body = body[2].replace(/<script[\s\S]*?<\/script>/g, '').replace(/\son[a-z]+=("[^"]*"|'[^']*')/g, '')
  let jsx = new HTMLtoJSX({ createClass: false }).convert(`<div class="${bodyClass}">${body}</div>`)
  jsx = jsx.replace(/<(input|textarea)([^>]*?)\svalue=/g, '<$1$2 defaultValue=').replace(/<(input)([^>]*?)\schecked(=\{?[^ />]*\}?)?/g, '<$1$2 defaultChecked')
    .replace(/<option([^>]*?)\sselected(=[^ >]*)?/g, '<option$1')
    .replace(/placeholder=\{([0-9.]+)\}/g, 'placeholder="$1"')
  fs.writeFileSync(`${outDir}/${name}.tsx`, `// Stitch screen: ${file.replace(/\.html$/, '')}\nexport default function ${name}() {\n  return (\n${jsx.split('\n').map(l => '    ' + l).join('\n')}\n  )\n}\n`)
  configs[name] = file[0]
}
fs.writeFileSync(`${outDir}/stitch.css`, [...styles].join('\n\n').replace(/body \{\s*min-height: max\(884px, 100dvh\);\s*\}\s*/g, '') + '\n')
console.log(Object.keys(map).length, 'screens;', styles.size, 'style blocks')
