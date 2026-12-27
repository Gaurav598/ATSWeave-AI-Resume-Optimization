FROM debian:bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates curl tar poppler-utils python3 \
    && rm -rf /var/lib/apt/lists/*

RUN curl -L -o /tmp/tectonic.tar.gz \
    https://github.com/tectonic-typesetting/tectonic/releases/download/tectonic%400.15.0/tectonic-0.15.0-x86_64-unknown-linux-gnu.tar.gz \
    && tar -xzf /tmp/tectonic.tar.gz -C /usr/local/bin \
    && rm /tmp/tectonic.tar.gz

RUN useradd --create-home --uid 1001 latexuser
WORKDIR /app
COPY server.py /app/server.py
RUN chown -R latexuser:latexuser /app
USER latexuser

EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=5s --retries=3 CMD python3 -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8080/health', timeout=3)" || exit 1
CMD ["python3", "/app/server.py"]
