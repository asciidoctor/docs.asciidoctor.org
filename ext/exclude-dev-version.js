'use strict'

const { dirname } = require('node:path')

/**
 * An Antora extension that excludes component version buckets with a prerelease value that ends with -dev or -alpha.0.
 *
 * A component version bucket that comes from the branch being reviewed (see review-content.js) is always kept.
 */
module.exports.register = function () {
  const { REVIEW_CONTENT_HEAD_URL: reviewUrl, REVIEW_CONTENT_HEAD_BRANCH: reviewBranch } = process.env
  const isReview = ({ url, gitdir, refname }) =>
    refname === reviewBranch && [url, gitdir, gitdir && dirname(gitdir)].includes(reviewUrl)
  this.once('contentAggregated', ({ contentAggregate }) => {
    let logger
    const newContentAggregate = []
    for (const componentVersionBucket of contentAggregate) {
      const { name, version, prerelease, origins = [] } = componentVersionBucket
      if (reviewUrl && origins.some(isReview)) {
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
