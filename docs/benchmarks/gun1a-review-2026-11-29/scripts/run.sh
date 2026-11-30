set -u
P="arquitens:cr90:9000 providence:venator:9000 mc75:imperial:9000 mc80liberty:imperial:9000 imperial:venator:9000 recusant:acclamator:9000 munificent:nebulonb:9000 imperial:imperial:9000"
for side in base cand; do R=$([ $side = base ] && echo /tmp/ks-base || echo /home/user/kuat-shipwright)
 for p in $P; do IFS=: read a t d <<<"$p"; echo "$side $a $t"; node --max-old-space-size=6000 gunduel.cjs $R $a $t $d 3 900 > $side-$a-$t.json 2> $side-$a-$t.err & 
  while [ $(jobs -r | wc -l) -ge 2 ]; do sleep 2; done; done; done; wait; echo DONE
