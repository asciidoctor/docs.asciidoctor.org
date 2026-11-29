'use strict'

const { dirname } = require('node:path')

/**
 * An Antora extension that excludes component version buckets with a prerelease value that ends with -dev or -alpha.0.
 *
 * A component version bucket that comes from the branch being previewed (see preview-content-source.js) is always kept.
 */
module.exports.register = function () {
  const { PREVIEW_HEAD_URL: previewUrl, PREVIEW_HEAD_BRANCH: previewBranch } = process.env
  const isPreview = ({ url, gitdir, refname }) =>
    refname === previewBranch && [url, gitdir, gitdir && dirname(gitdir)].includes(previewUrl)
  this.once('contentAggregated', ({ contentAggregate }) => {
    let logger
    const newContentAggregate = []
    for (const componentVersionBucket of contentAggregate) {
      const { name, version, prerelease, origins = [] } = componentVersionBucket
      if (previewUrl && origins.some(isPreview)) {
        newContentAggregate.push(componentVersionBucket)
        continue
      }
      if (prerelease && prerelease.constructor === String &&
          (prerelease.endsWith('-dev') || prerelease.endsWith('-alpha.0'))) {
        logger ??= this.getLogger('exclude-dev-version')
        logger.info(`Excluding component version bucket ${version}@${name} (prerelease: ${prerelease})`)
        continue
      }
      newContentAggregate.push(componentVersionBucket)
    }
    this.updateVariables({ contentAggregate: newContentAggregate })
  })
}
