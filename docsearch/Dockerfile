# Runs the DocSearch scraper from source because the algolia/docsearch-scraper image is no longer available on Docker Hub.
# Adapted from the Dockerfiles of the scraper:
# - https://github.com/algolia/docsearch-scraper/blob/v1.12.0/scraper/dev/docker/Dockerfile.base
# - https://github.com/algolia/docsearch-scraper/blob/v1.12.0/scraper/dev/docker/Dockerfile
# NOTE Chrome is not installed, so the scraper configuration cannot use js_render or URL patterns with named groups.
FROM python:3.6-slim

# The commit of tag v1.12.0
ARG SCRAPER_COMMIT=079211657549d13098291bb97eb7e1bb558d5688

ENV LANG=C.UTF-8 PIPENV_HIDE_EMOJIS=1 PYTHONUNBUFFERED=1

WORKDIR /opt/docsearch-scraper

ADD https://github.com/algolia/docsearch-scraper/archive/${SCRAPER_COMMIT}.tar.gz /tmp/scraper.tar.gz

# NOTE pipenv verifies the hashes in Pipfile.lock
RUN tar -xzf /tmp/scraper.tar.gz --strip-components=1 \
  && rm /tmp/scraper.tar.gz \
  && pip install --no-cache-dir pipenv==2022.4.8 \
  && pipenv sync

WORKDIR /opt/docsearch-scraper/scraper

ENV PIPENV_PIPFILE=/opt/docsearch-scraper/Pipfile

ENTRYPOINT ["pipenv", "run", "python", "-m", "src.index"]
