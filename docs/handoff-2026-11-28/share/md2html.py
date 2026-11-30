import re,sys,html
def inline(t):
    t=html.escape(t,quote=False)
    t=re.sub(r'`([^`]+)`',lambda m:'<code>'+m.group(1)+'</code>',t)
    t=re.sub(r'\*\*([^*]+)\*\*',r'<strong>\1</strong>',t)
    return t
def slug(s):
    s=re.sub(r'<[^>]+>','',s);s=re.sub(r'[^a-z0-9]+','-',s.lower()).strip('-');return s
def convert(md,idprefix=''):
    out=[];toc=[];lines=md.split('\n');i=0
    stack=[]  # list stack of (indent, tag)
    def close_lists(to=-1):
        while stack and stack[-1][0]>to:
            out.append('</li></%s>'%stack.pop()[1])
    para=[]
    def flush():
        nonlocal para
        if para: out.append('<p>'+inline(' '.join(para))+'</p>');para=[]
    while i<len(lines):
        l=lines[i]
        if l.startswith('```'):
            flush();close_lists();j=i+1;buf=[]
            while not lines[j].startswith('```'):buf.append(lines[j]);j+=1
            out.append('<div class="scroll"><pre><code>'+html.escape('\n'.join(buf))+'</code></pre></div>');i=j+1;continue
        m=re.match(r'^(#{1,3}) (.*)',l)
        if m:
            flush();close_lists();lvl=len(m.group(1));txt=m.group(2)
            if lvl==1:i+=1;continue
            sid=idprefix+slug(txt);out.append('<h%d id="%s">%s</h%d>'%(lvl,sid,inline(txt),lvl))
            if lvl==2:toc.append((sid,txt))
            i+=1;continue
        if l.startswith('|'):
            flush();close_lists();rows=[]
            while i<len(lines) and lines[i].startswith('|'):rows.append(lines[i]);i+=1
            cells=lambda r:[c.strip() for c in r.strip().strip('|').split('|')]
            head=cells(rows[0]);aligns=['right' if c.strip().endswith(':') and not c.strip().startswith(':') else 'left' for c in cells(rows[1])]
            t='<div class="scroll"><table><thead><tr>'+''.join('<th style="text-align:%s">%s</th>'%(a,inline(c)) for c,a in zip(head,aligns))+'</tr></thead><tbody>'
            for r in rows[2:]:t+='<tr>'+''.join('<td style="text-align:%s">%s</td>'%(a,inline(c)) for c,a in zip(cells(r),aligns))+'</tr>'
            out.append(t+'</tbody></table></div>');continue
        m=re.match(r'^( *)([-*]|\d+\.) (.*)',l)
        if m:
            flush();ind=len(m.group(1));tag='ol' if m.group(2)[0].isdigit() else 'ul'
            if not stack or ind>stack[-1][0]:out.append('<%s>'%tag);stack.append((ind,tag));out.append('<li>'+inline(m.group(3)))
            else:
                close_lists(ind)
                if stack and stack[-1][0]==ind:out.append('</li><li>'+inline(m.group(3)))
                else:out.append('<%s>'%tag);stack.append((ind,tag));out.append('<li>'+inline(m.group(3)))
            i+=1;continue
        if not l.strip():
            flush()
            # keep lists open across a blank line only if the next line continues them
            nxt=next((x for x in lines[i+1:] if x.strip()),'')
            if not re.match(r'^ *([-*]|\d+\.) ',nxt):close_lists()
            i+=1;continue
        if stack:close_lists()
        if l.startswith('> '):flush();out.append('<blockquote>'+inline(l[2:])+'</blockquote>');i+=1;continue
        para.append(l.strip());i+=1
    flush();close_lists()
    return '\n'.join(out),toc
if __name__=='__main__':
    body,toc=convert(open(sys.argv[1]).read(),sys.argv[2] if len(sys.argv)>2 else '')
    import json;print(json.dumps({'body':body,'toc':toc}))
