#!/bin/sh
# Build the GitHub Pages version (separate, cacheable files) and publish it to the gh-pages branch.
set -e
cd "$(dirname "$0")/.."
npm run build:pages
tmp=$(mktemp -d)
git worktree add -f "$tmp" gh-pages
find "$tmp" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
cp -R dist-pages/. "$tmp"/
touch "$tmp/.nojekyll"
cd "$tmp"
git add -A
git commit -q -m "Publish Tayyiba (multi-file build)" || echo "nothing new to publish"
git push -q origin gh-pages
cd - >/dev/null
git worktree remove --force "$tmp"
echo "published: https://sviatoslavgladyshev.github.io/tayyiba/"
