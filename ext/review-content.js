'use strict'

/**
 * An Antora extension that swaps one branch of a content source for the head branch of a pull request,
 * so the content of the pull request can be reviewed in the site.
 *
 * It is driven by environment variables, so the playbook stays untouched.
 *
 *   REVIEW_CONTENT_REPOSITORY   the repository that received the pull request (e.g., asciidoctor/asciidoctorj)
 *   REVIEW_CONTENT_BASE_BRANCH  the branch the pull request targets (e.g., main)
 *   REVIEW_CONTENT_HEAD_URL     the clone URL (or absolute local path) of the repository that holds the pull request branch
 *   REVIEW_CONTENT_HEAD_BRANCH  the pull request branch
 */
module.exports.register = function () {
  const { REVIEW_CONTENT_REPOSITORY: repository, REVIEW_CONTENT_BASE_BRANCH: baseBranch } = process.env
  const { REVIEW_CONTENT_HEAD_URL: headUrl, REVIEW_CONTENT_HEAD_BRANCH: headBranch } = process.env
  if (!(repository && baseBranch && headUrl && headBranch)) return
  const logger = this.getLogger('review-content')
  this.once('playbookBuilt', ({ playbook }) => {
    playbook = JSON.parse(JSON.stringify(playbook))
    const sources = playbook.content.sources
    const source = sources.find(({ url }) => url.replace(/\.git$/, '').endsWith('/' + repository))
    if (!source) throw new Error(`No content source found for ${repository}`)
    const branches = [source.branches].flat().flatMap((it) => it.split(',')).map((it) => it.trim())
    if (!branches.includes(baseBranch)) {
      logger.info(`Branch ${baseBranch} of ${repository} is not published, so there is nothing to review`)
      return
    }
    playbook.content.sources = sources.flatMap((it) =>
      it === source
        ? [
            { ...source, branches: [...branches, '!' + baseBranch] },
            { ...source, url: headUrl, branches: [headBranch], editUrl: false },
          ]
        : it
    )
    logger.info(`Using ${headBranch} of ${headUrl} in place of ${baseBranch} of ${repository}`)
    this.updateVariables({ playbook })
  })
}
