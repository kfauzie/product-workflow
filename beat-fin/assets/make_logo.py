# Builds fin-logo.svg and fin-mark.svg, traced from the Fin logo image supplied in chat.
# Mark: 3x3 circles joined by a centre square, cut by four bands of pointed lenses that meet at the junctions.
r=67.5; cs=[67.5,242.5,417.5]; J=[155,330]; hw=20; tl=56; g=7
def hpiece(a,b,c,pa,pb):
    s=f"M{a},{c}" if pa else f"M{a},{c-hw}"
    if pa: s+=f" C{a+20},{c-14} {a+36},{c-hw} {a+tl},{c-hw}"
    s+=f" L{(b-tl) if pb else b},{c-hw}"
    if pb: s+=f" C{b-36},{c-hw} {b-20},{c-14} {b},{c} C{b-20},{c+14} {b-36},{c+hw} {b-tl},{c+hw}"
    else: s+=f" L{b},{c+hw}"
    s+=f" L{(a+tl) if pa else a},{c+hw}"
    if pa: s+=f" C{a+36},{c+hw} {a+20},{c+14} {a},{c}"
    return s+" Z"
cut=[]
for c in J:
    for a,b,pa,pb in [(-10,J[0]-g,False,True),(J[0]+g,J[1]-g,True,True),(J[1]+g,495,True,False)]:
        p=hpiece(a,b,c,pa,pb); cut+= [f'<path d="{p}"/>', f'<path d="{p}" transform="matrix(0 1 1 0 0 0)"/>']
circles="".join(f'<circle cx="{x}" cy="{y}" r="{r}"/>' for x in cs for y in cs)
def mark(mid): return f'<defs><mask id="{mid}" maskUnits="userSpaceOnUse" x="0" y="0" width="485" height="485"><g fill="#fff">{circles}<rect x="67.5" y="67.5" width="350" height="350"/></g><g fill="#000">{"".join(cut)}</g></mask></defs><rect width="485" height="485" fill="currentColor" mask="url(#{mid})"/>'
word='<g fill="currentColor"><path d="M590 35H849V103H659V208H849V276H659V450H590Z"/><path d="M884 35H953V103H884Z"/><path d="M884 138H953V450H884Z"/><path d="M988 138H1057V178C1085 145 1120 132 1157 132C1235 132 1277 185 1277 290V450H1208V290C1208 225 1185 192 1137 192C1090 192 1057 230 1057 290V450H988Z"/></g>'
open('fin-logo.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 487" color="#111111" role="img" aria-label="Fin">{mark("finlogo")}{word}</svg>\n')
open('fin-logo-white.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 487" color="#ffffff" role="img" aria-label="Fin">{mark("finlogow")}{word}</svg>\n')
open('fin-mark.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -10 505 505" color="#111111" role="img" aria-label="Fin">{mark("finmark")}</svg>\n')
