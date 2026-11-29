'use strict'

/**
 * An Antora extension that swaps one branch of a content source for the head branch of a pull request.
 *
 * It is driven by environment variables, so the playbook stays untouched.
 *
 *   PREVIEW_REPOSITORY   the repository that received the pull request (e.g., asciidoctor/asciidoctorj)
 *   PREVIEW_BASE_BRANCH  the branch the pull request targets (e.g., main)
 *   PREVIEW_HEAD_URL     the clone URL (or absolute local path) of the repository that holds the pull request branch
 *   PREVIEW_HEAD_BRANCH  the pull request branch
 */
module.exports.register = function () {
  const { PREVIEW_REPOSITORY: repository, PREVIEW_BASE_BRANCH: baseBranch } = process.env
  const { PREVIEW_HEAD_URL: headUrl, PREVIEW_HEAD_BRANCH: headBranch } = process.env
  if (!(repository && baseBranch && headUrl && headBranch)) return
  const logger = this.getLogger('preview-content-source')
  this.once('playbookBuilt', ({ playbook }) => {
    playbook = JSON.parse(JSON.stringify(playbook))
    const sources = playbook.content.sources
    const idx = sources.findIndex(({ url }) => url.replace(/\.git$/, '').endsWith('/' + repository))
    if (idx < 0) throw new Error(`No content source found for ${repository}`)
    const source = sources[idx]
    const branches = [source.branches].flat().flatMap((it) => it.split(',')).map((it) => it.trim())
    if (!branches.includes(baseBranch)) {
      logger.info(`Branch ${baseBranch} of ${repository} is not published, so there is nothing to preview`)
      return
    }
    source.branches = [...branches, '!' + baseBranch]
    sources.splice(idx + 1, 0, { ...source, url: headUrl, branches: [headBranch], editUrl: false })
    logger.info(`Using ${headBranch} of ${headUrl} in place of ${baseBranch} of ${repository}`)
    this.updateVariables({ playbook })
  })
}
