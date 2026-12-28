// Castavo development releases: one deterministic version per first-parent main
// commit after versioning was introduced. No release commits or build dependency.
import {execFileSync} from 'node:child_process'
import {pathToFileURL} from 'node:url'

export const BASELINE = '4a58f800ae5a0b704cd40549c881884683866881'
const run = (command, args) => execFileSync(command, args, {encoding: 'utf8', maxBuffer: 16 * 1024 * 1024}).trim()
const git = (...args) => run('git', args)
const gh = (...args) => run('gh', args)

export function planReleases(history, baseline = BASELINE, withheld = new Set()) {
  const start = history.indexOf(baseline)
  if (start < 0) throw new Error('Release baseline is not on main first-parent history; fetch full history and check for a rewritten main.')
  return history.slice(start + 1).map((sha, index) => ({
    tag: 'v0.1.' + (index + 1), sha, previous: history[start + index]
  })).filter(({sha}) => !withheld.has(sha))
}

const clean = value => value
  .replace(/\[(?:skip ci|ci skip|no ci|skip actions|actions skip)\]/gi, '')
  .trim().replace(/[\x00-\x1f\x7f]/g, ' ')
  .replace(/[\\`*_\[\]<>#]/g, '\\$&')

export function releaseNotes(entry, subject, changes, repository) {
  const lines = changes.length ? changes : [subject]
  const summary = lines.map(line => '- ' + clean(line)).join('\n')
  return [
    '**LAST 961 — Made by Castavo**',
    'Development snapshot (not a production-readiness certification).',
    '## What changed',
    clean(subject),
    summary.slice(0, 24000),
    '## Source',
    'Commit: `' + entry.sha + '`',
    'Full changes: https://github.com/' + repository + '/compare/' + entry.previous + '...' + entry.sha
  ].filter(Boolean).join('\n\n')
}

// Dependencies are injected so retry, conflicts, and missing releases can be
// exercised without any GitHub writes.
export function reconcile(plan, releases, tagCommit, publish) {
  const published = []
  for (const entry of plan) {
    const release = releases.get(entry.tag)
    const tagged = tagCommit(entry.tag)
    if (tagged && tagged !== entry.sha) throw new Error('Conflicting existing tag ' + entry.tag + '; refusing to overwrite it.')
    if (release) {
      if (release.draft || !tagged) throw new Error('Existing release ' + entry.tag + ' is a draft or has no verified tag; manual review required.')
      continue
    }
    publish(entry, {tagExists: Boolean(tagged), latest: entry === plan.at(-1)})
    published.push(entry.tag)
  }
  return published
}

export function main() {
  const repository = process.env.GITHUB_REPOSITORY
  if (repository !== 'hassandakik/battleroyalelebanon') throw new Error('Run the release publisher only in the LAST 961 repository.')
  const history = git('rev-list', '--first-parent', '--reverse', 'HEAD').split('\n').filter(Boolean)
  // Keep assigned versions stable while honoring development commits that
  // must never be picked up by the scheduled publishing recovery.
  const withheld = new Set(git('log', '--first-parent', '--format=%H', '--fixed-strings',
    '--grep=[skip release]', 'HEAD').split('\n').filter(Boolean))
  const plan = planReleases(history, BASELINE, withheld)
  // Read the entire release list first; an API failure must never look like
  // an empty list and create duplicate releases.
  const output = gh('api', '--paginate', 'repos/' + repository + '/releases?per_page=100', '--jq', '.[] | [.tag_name, (.draft|tostring)] | @tsv')
  const releases = new Map(output.split('\n').filter(Boolean).map(line => {
    const [tag, draft] = line.split('\t')
    return [tag, {draft: draft === 'true'}]
  }))
  const tags = new Map(git('for-each-ref', '--format=%(refname:short)%09%(objectname)%09%(*objectname)', 'refs/tags').split('\n').filter(Boolean).map(line => {
    const [tag, sha, peeled] = line.split('\t')
    return [tag, peeled || sha]
  }))
  const created = reconcile(plan, releases, tag => tags.get(tag), (entry, options) => {
    const subject = git('show', '-s', '--format=%s', entry.sha)
    const changes = git('log', '--no-merges', '--format=%h %s', entry.previous + '..' + entry.sha).split('\n').filter(Boolean)
    const notes = releaseNotes(entry, subject, changes, repository)
    gh('release', 'create', entry.tag,
      '--repo', repository, '--target', entry.sha,
      '--title', entry.tag + ' — LAST 961 | Castavo',
      '--notes', notes, '--latest=' + options.latest,
      ...(options.tagExists ? ['--verify-tag'] : []))
    console.log('Published ' + entry.tag + ' at ' + entry.sha)
  })
  console.log(created.length ? 'Published ' + created.length + ' release(s).' : 'All main releases are current.')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
