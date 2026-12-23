# Runs the DocSearch scraper from source because the algolia/docsearch-scraper image is no longer available on Docker Hub.
# Adapted from the Dockerfiles of the scraper:
# - https://github.com/algolia/docsearch-scraper/blob/v1.15.0/scraper/dev/docker/Dockerfile.base
# - https://github.com/algolia/docsearch-scraper/blob/v1.15.0/scraper/dev/docker/Dockerfile
# NOTE Chrome is not installed, so the scraper configuration cannot use js_render or URL patterns with named groups.
FROM python:3.14-slim

# The commit of tag v1.15.0
ARG SCRAPER_COMMIT=bc1d485bbb15dc7fb28736fa109079c3b0cc2808

ENV PYTHONUNBUFFERED=1

WORKDIR /opt/docsearch-scraper

COPY requirements.txt /tmp/requirements.txt

RUN pip install --no-cache-dir --root-user-action=ignore -r /tmp/requirements.txt

ADD https://github.com/algolia/docsearch-scraper/archive/${SCRAPER_COMMIT}.tar.gz /tmp/scraper.tar.gz

# NOTE later versions of Scrapy renamed the method that follows the links of a page from parse to _parse.
# The grep command stops the build if the replacement does not apply
RUN tar -xzf /tmp/scraper.tar.gz --strip-components=1 \
  && rm /tmp/scraper.tar.gz \
  && sed -i 's/return self\.parse(response)/return self._parse(response)/' scraper/src/documentation_spider.py \
  && grep -q 'return self\._parse(response)' scraper/src/documentation_spider.py

WORKDIR /opt/docsearch-scraper/scraper

ENTRYPOINT ["python", "-m", "src.index"]
