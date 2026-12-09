#!/usr/bin/env bash
set -euo pipefail

REPO_URL="${1:-}"
if [ -z "$REPO_URL" ]; then
  echo "Usage: ./push-to-git.sh <your-git-repo-url>"
  echo "Example: ./push-to-git.sh https://github.com/YOUR_USERNAME/octasim-book.git"
  exit 1
fi

if [ ! -d .git ]; then
  git init -b main
fi

git add .
if ! git diff --cached --quiet; then
  git commit -m "Publish Causal Geometry Book with invite-only human & AI guest API"
fi

if git remote get-url origin >/dev/null 2>&1; then
  git remote set-url origin "$REPO_URL"
else
  git remote add origin "$REPO_URL"
fi

git push -u origin main
echo "Done! Now connect this repository in Cloudflare Pages (Output directory: public)."
