#!/bin/bash
# usage: fulltests.sh <root> <outdir> [jobs=3] — runs every tests/*.cjs except example-figures-regression, writes one log per test and summary.tsv
ROOT=$1; OUT=$2; J=${3:-3}; mkdir -p $OUT
cd $ROOT
ls tests/*.cjs | grep -v example-figures-regression > $OUT/list.txt
run1(){ t=$1; n=$(basename $t .cjs); s=$(date +%s); timeout 2700 node --max-old-space-size=4000 --test $t > $OUT/$n.log 2>&1; c=$?; e=$(date +%s); p=$(grep -E '^# pass' $OUT/$n.log | awk '{print $3}'); f=$(grep -E '^# fail' $OUT/$n.log | awk '{print $3}'); echo -e "$n\t$c\t${p:-0}\t${f:-0}\t$((e-s))" >> $OUT/summary.tsv; }
export -f run1; export OUT
cat $OUT/list.txt | xargs -P $J -I{} bash -c 'run1 {}'
echo ALL_TESTS_DONE >> $OUT/summary.tsv
