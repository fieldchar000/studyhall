// node scripts/upload-stable.cjs <version>
// Adds copies of the installer with fixed names to the GitHub release, so this link always downloads the newest version
// (handy to give to friends): https://github.com/fieldchar000/studyhall/releases/latest/download/Armillary-Setup.exe
// The old Studyhall-Setup.exe name is kept too, for links given out before the rename.
// Needs GITHUB_TOKEN in .env (never printed).

const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { loadEnv } = require('./env.cjs')

const REPO = 'fieldchar000/studyhall'
const NAMES = ['Armillary-Setup.exe', 'Studyhall-Setup.exe']

async function uploadStable(version) {
  const { GITHUB_TOKEN } = loadEnv()
  if (!GITHUB_TOKEN) throw new Error('GITHUB_TOKEN missing in .env')
  const headers = { authorization: `Bearer ${GITHUB_TOKEN}`, accept: 'application/vnd.github+json', 'user-agent': 'studyhall-release' }
  const gh = async (url, init = {}) => {
    const r = await fetch(url, { ...init, headers: { ...headers, ...init.headers } })
    if (!r.ok && r.status !== 204) throw new Error(`GitHub ${init.method ?? 'GET'} ${new URL(url).pathname}: ${r.status}`)
    return r.status === 204 ? null : r.json()
  }
  const release = await gh(`https://api.github.com/repos/${REPO}/releases/tags/v${version}`)
  for (const a of release.assets.filter((x) => NAMES.includes(x.name))) await gh(`https://api.github.com/repos/${REPO}/releases/assets/${a.id}`, { method: 'DELETE' })
  const file = readFileSync(join(__dirname, '..', 'dist', `Armillary-Setup-${version}.exe`))
  for (const name of NAMES)
    await gh(`https://uploads.github.com/repos/${REPO}/releases/${release.id}/assets?name=${name}`, {
      method: 'POST',
      headers: { 'content-type': 'application/octet-stream' },
      body: file
    })
  console.log(`Uploaded ${NAMES.join(' and ')} (${(file.length / 1e6).toFixed(0)} MB) to v${version}`)
}

module.exports = { uploadStable }

if (require.main === module) {
  uploadStable(process.argv[2]).catch((e) => {
    console.error('FAILED:', e.message)
    process.exit(1)
  })
}
