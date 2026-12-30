import json,sys
for l in open(sys.argv[1]):
    o=json.loads(l);print('%-5s %-8s>%-8s s%d %-7s %5ds %-6s A %s %.2f D %s %.2f done %.2f lost %d taken %d  v0 %s  %.0fms/t %ds'%(o['aim'],o['A'],o['D'],o['seed'],{0:'ATT',1:'DEF',None:'-'}[o['win']],o['t'],o['why'],o['left'][0],o['str'][0],o['left'][1],o['str'][1],o['done'],o['lost'],o['taken'],o['v0'],o['msT'],o['wall']))
