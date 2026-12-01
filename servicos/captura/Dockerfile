FROM golang:1.27.4-trixie AS scraper-build
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/browsers \
    PLAYWRIGHT_DRIVER_PATH=/opt/ms-playwright-go
ARG SCRAPER_REF=5ff945b977851764e64a2485397b3420074a3ad9
ARG PLAYWRIGHT_GO_VERSION=v0.6100.0
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates git \
    && rm -rf /var/lib/apt/lists/* \
    && go install github.com/mxschmitt/playwright-go/cmd/playwright@${PLAYWRIGHT_GO_VERSION} \
    && mkdir -p /opt/browsers \
    && playwright install chromium --with-deps
WORKDIR /src/google-maps-scraper
RUN git init \
    && git remote add origin https://github.com/gosom/google-maps-scraper.git \
    && git fetch --depth 1 origin ${SCRAPER_REF} \
    && git checkout FETCH_HEAD \
    && go mod download \
    && CGO_ENABLED=0 go build -ldflags="-w -s" -o /usr/local/bin/google-maps-scraper .

FROM python:3.11-slim-trixie
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PROSPECCAO_DATA_DIR=/data \
    HOME=/data \
    PLAYWRIGHT_BROWSERS_PATH=/opt/browsers \
    PLAYWRIGHT_DRIVER_PATH=/opt/ms-playwright-go \
    GOOGLE_MAPS_SCRAPER_BIN=/usr/local/bin/google-maps-scraper
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates libnss3 libnspr4 libatk1.0-0 libatk-bridge2.0-0 libcups2 \
    libdrm2 libdbus-1-3 libxkbcommon0 libatspi2.0-0 libx11-6 libxcomposite1 \
    libxdamage1 libxext6 libxfixes3 libxrandr2 libgbm1 libpango-1.0-0 \
    libcairo2 libasound2 \
    && rm -rf /var/lib/apt/lists/*
COPY --from=scraper-build /usr/local/bin/google-maps-scraper /usr/local/bin/google-maps-scraper
COPY --from=scraper-build /opt/browsers /opt/browsers
COPY --from=scraper-build /opt/ms-playwright-go /opt/ms-playwright-go
WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY . ./
RUN useradd --system --uid 10001 --create-home captura \
    && mkdir -p /data \
    && chmod -R 755 /opt/browsers /opt/ms-playwright-go \
    && chown -R 10001:10001 /opt/browsers \
    && chown -R 10001:10001 /app /data
USER 10001:10001
EXPOSE 4310
VOLUME ["/data"]
CMD ["python", "worker.py"]
