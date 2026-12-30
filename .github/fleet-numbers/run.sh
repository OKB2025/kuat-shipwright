# one battle: TAG ROOT A B SEED
cd "$RUNNER_TEMP/w"; HERE="$GITHUB_WORKSPACE/.github/fleet-numbers"
env FL="$(cat "$HERE/fl2.json")" TAG=$1 KS="$RUNNER_TEMP/w/$2" UP=1 T=3600 WALL=1300 PL="$RUNNER_TEMP/w/p-$1-$3-$4-$5.json" node --max-semi-space-size=64 --max-old-space-size=3000 "$HERE/gl.cjs" $3 $4 $5 | sed 's/^{/@@R {/'
