# RepoHealth — static web app + Python CLI in one small image.
# Build:  docker build -t repohealth .
# Web:    docker run --rm -p 8080:8080 repohealth
#         then open http://localhost:8080
# CLI:    docker run --rm repohealth python3 cli/repohealth.py facebook/react
FROM python:3.12-alpine

WORKDIR /app

# Copy only what the app and CLI need (see .dockerignore for exclusions).
COPY index.html manifest.json icon.svg sw.js robots.txt sitemap.xml ./
COPY assets ./assets
COPY docs ./docs
COPY cli ./cli

EXPOSE 8080
# Standard-library static server; no dependencies to install.
CMD ["python3", "-m", "http.server", "8080", "--bind", "0.0.0.0"]
