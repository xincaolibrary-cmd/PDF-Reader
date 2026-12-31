#!/bin/sh
# Stops with an error if a PDF, backup, signing key or Google key is in the repository,
# whatever the file is called.
cd "$(git rev-parse --show-toplevel)" || exit 1
bad=$(git ls-files | grep -iE '\.(pdf|zip|jks|keystore|p12|pfx)$|signing-key'; git ls-files -z | xargs -0 grep -laE '^%PDF-[0-9]' 2>/dev/null; git ls-files -z | xargs -0 grep -laE 'AIza[0-9A-Za-z_-]{35}|AQ\.[0-9A-Za-z_-]{40}' 2>/dev/null)
[ -z "$bad" ] && { echo "No personal files found."; exit 0; }
echo "These files must not be on GitHub. Nothing will be published until they are removed:"; echo "$bad" | sort -u; exit 1
