"""벽(2.5m)과 바닥(4m, 이름이 f로 시작): 돌·철판을 실제로 쌓고 정면에서 찍어 이어 붙는 무늬 한 장으로 만든다"""
import bpy,bmesh,math,random,sys
from mathutils import Vector,Matrix,noise
kind=sys.argv[-2]; OUT=sys.argv[-1]; R=random.Random(11); FLOOR=kind[0]=='f' and kind!='forge'; W=4.0 if FLOOR else 2.5
def srgb(h):
    c=[(h>>s&255)/255 for s in (16,8,0)]
    return tuple(x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c)
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
def mat(name,h,rough=.6,moss=None,rust=None,vary=1):
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree; b=n.nodes['Principled BSDF']; b.inputs['Roughness'].default_value=1; b.inputs['Specular IOR Level'].default_value=0
    tc=n.nodes.new('ShaderNodeTexCoord'); oi=n.nodes.new('ShaderNodeObjectInfo'); 
    no=n.nodes.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value=7; no.inputs['Detail'].default_value=6
    ma=n.nodes.new('ShaderNodeVectorMath'); ma.operation='ADD'; cr=n.nodes.new('ShaderNodeCombineXYZ'); mu=n.nodes.new('ShaderNodeMath'); mu.operation='MULTIPLY'; mu.inputs[1].default_value=40
    L=n.links.new; L(tc.outputs['Object'],ma.inputs[0]); L(oi.outputs['Object Index'],mu.inputs[0]); L(mu.outputs[0],cr.inputs[0]); L(cr.outputs[0],ma.inputs[1]); L(ma.outputs[0],no.inputs['Vector'])
    ra=n.nodes.new('ShaderNodeValToRGB'); c=srgb(h); e=ra.color_ramp.elements
    e[0].position=.32; e[0].color=(*[x*(1-.26*vary) for x in c],1); e[1].position=.68; e[1].color=(*[min(1,x*(1+.22*vary)) for x in c],1)
    L(no.outputs['Fac'],ra.inputs['Fac']); out=ra.outputs['Color']
    for spec,sc2,lo in ((moss,3.2,.57),(rust,2.6,.55)):
        if not spec: continue
        n2=n.nodes.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value=sc2; n2.inputs['Detail'].default_value=8; L(ma.outputs[0],n2.inputs['Vector'])
        r2=n.nodes.new('ShaderNodeValToRGB'); r2.color_ramp.elements[0].position=lo; r2.color_ramp.elements[1].position=lo+.09; L(n2.outputs['Fac'],r2.inputs['Fac'])
        mx=n.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; L(r2.outputs['Color'],mx.inputs[0]); L(out,mx.inputs[6]); mx.inputs[7].default_value=(*srgb(spec),1); out=mx.outputs[2]
    L(out,b.inputs['Base Color']); return m
idx=0
def put(bm,loc,m,smooth=False):
    """가장자리를 넘는 돌은 반대편에도 놓아 무늬가 이어지게 한다"""
    global idx; idx+=1
    me=bpy.data.meshes.new('b'); bm.to_mesh(me); bm.free(); me.materials.append(m)
    if smooth: me.shade_smooth()
    for dx in (-W,0,W):
        for dz in (-W,0,W):
            if abs(loc[0]+dx-W/2)>W/2+.9 or abs(loc[1]+dz-W/2)>W/2+.7: continue
            o=bpy.data.objects.new('b',me); o.location=(loc[0]+dx,loc[1]+dz,loc[2]); o.pass_index=idx; bpy.context.collection.objects.link(o)
def stone(w,h,d=.16,bev=.02,rough=.008,chip=.3):
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1,matrix=Matrix.Diagonal((w,h,d,1)))
    bmesh.ops.bevel(bm,geom=bm.edges[:],offset=bev,segments=2,profile=.6,affect='EDGES')
    # 귀퉁이가 깨진 돌
    for sx in (-1,1):
        for sy in (-1,1):
            if R.random()<chip:
                s=R.uniform(.03,.085); nn=Vector((sx*R.uniform(.6,1),sy*R.uniform(.6,1),R.uniform(.5,1.2))).normalized()
                r=bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=Vector((sx*w/2,sy*h/2,d/2))-nn*s,plane_no=nn,clear_outer=True)
                es=[g for g in r['geom_cut'] if isinstance(g,bmesh.types.BMEdge)]
                if es: bmesh.ops.edgeloop_fill(bm,edges=es)
    bmesh.ops.triangulate(bm,faces=bm.faces[:]); 
    for _ in range(4): bmesh.ops.subdivide_edges(bm,edges=[e for e in bm.edges if e.calc_length()>(.08 if FLOOR else .045)],cuts=1); bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>3])
    o=Vector((R.random()*90,R.random()*90,0)); bm.normal_update()
    for v in bm.verts: v.co+=v.normal*(noise.noise(v.co*9+o)*rough+noise.noise(v.co*28+o)*rough*.45)
    return bm
def rows(hs,cols,m,gap=.018,**k):
    y=0
    for r,h in enumerate(hs):
        n=cols[r%len(cols)]; ws=[R.uniform(.75,1.25) for _ in range(n)]; t=sum(ws); x=(r%2)*.31+R.uniform(0,.1)
        for w in ws:
            w=w/t*W; b=stone(w-gap,h-gap,**k); a=R.uniform(-.006,.006); b.transform(Matrix.Rotation(a,4,'Z')@Matrix.Rotation(R.uniform(-.02,.02),4,'X'))
            put(b,((x+w/2)%W,y+h/2,R.uniform(-.014,.014)),R.choice(m)); x+=w
        y+=h
back={'sand':0x8d7654,'moss':0x39452a,'tide':0x35595c,'forge':0x2a1a14,'fsand':0xd9b97c,'ftemple':0x6f7446,'ftide':0x5d7476,'fforge':0x1d1a18,'ssage':0x2f3d36,'scoral':0x8a625c,'stower':0x77828d,'froad':0x3a424b}[kind]
# 가장자리가 이어지는 높낮이(정수 번 되풀이하는 물결을 섞는다)
WV=[(R.randint(-5,5),R.randint(-5,5),R.random()*6.28) for _ in range(14)]
def wave(x,y): return sum(math.sin(math.tau*(a*x+b*y)/W+p)/(1+.35*math.hypot(a,b)) for a,b,p in WV)/5
def ground(h,color,ripple=.0,base=0.):
    n=260; bm=bmesh.new(); g=[[None]*(n+1) for _ in range(n+1)]
    for i in range(n+1):
        for j in range(n+1):
            x,y=i/n*W,j/n*W; q=wave(x,y); r=math.sin(math.tau*(9*y+2*x)/W+q*3.4)
            g[i][j]=bm.verts.new((x,y,base+q*h+ripple*(r*.5+.5)**1.6*max(0,.55+wave(y,x))))
    for i in range(n):
        for j in range(n): bm.faces.new((g[i][j],g[i+1][j],g[i+1][j+1],g[i][j+1]))
    me=bpy.data.meshes.new('g'); bm.to_mesh(me); bm.free(); me.shade_smooth(); me.materials.append(color); o=bpy.data.objects.new('g',me); bpy.context.collection.objects.link(o)
    for dx in (-W,0,W):
        for dy in (-W,0,W):
            if dx or dy: c=o.copy(); c.location=(dx,dy,0); bpy.context.collection.objects.link(c)
def pebbles(n,cs,lo,hi,z,flat=.6):
    for _ in range(n):
        bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=2,radius=R.uniform(lo,hi)); o=Vector((R.random()*50,3,0))
        for v in bm.verts: v.co+=v.normal*noise.noise(v.co*14+o)*lo*.7
        bm.transform(Matrix.Diagonal((R.uniform(.9,1.6),1,flat,1))@Matrix.Rotation(R.random()*6,4,'Z')); x,y=R.uniform(0,W),R.uniform(0,W); put(bm,(x,y,z+wave(x,y)*.03),R.choice(cs),True)
def tufts(pts,cs):
    for x,y in pts:
        bm=bmesh.new()
        for _ in range(9):
            a=R.random()*6.28; L=R.uniform(.05,.12); d=Vector((math.cos(a),math.sin(a),0)); q=Vector((-d.y,d.x,0))*.011
            v=[bm.verts.new(p) for p in (-q,q,d*L*.6+q*.8+Vector((0,0,.05)),d*L+Vector((0,0,.035)),d*L*.6-q*.8+Vector((0,0,.05)))]; bm.faces.new(v)
        put(bm,(x%W,y%W,.07),R.choice(cs))
if kind!='fsand': bpy.ops.mesh.primitive_plane_add(size=12,location=(W/2,W/2,.012)); bpy.context.object.data.materials.append(mat('mortar',back))
if kind=='sand':
    ms=[mat(f's{i}',c) for i,c in enumerate((0xd2bd94,0xcdb78d,0xd7c49d,0xc8b186,0xd0ba90))]
    rows([.42,.4,.44,.4,.42,.42],[4,5,4,3],ms,bev=.016,rough=.006,chip=.28)
elif kind=='moss':
    ms=[mat(f's{i}',c,moss=0x6c7f48) for i,c in enumerate((0x949070,0x8a8868,0x9a9576,0x848463))]
    rows([.55,.4,.62,.41,.52],[3,4,3,4],ms,bev=.03,rough=.013,chip=.5,gap=.03)
    g=[mat('m1',0x55753a),mat('m2',0x67873f)]
    for _ in range(42):
        y=R.choice([0,.55,.95,1.57,1.98])+R.uniform(-.02,.05); bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=3,radius=R.uniform(.035,.085)); o=Vector((R.random()*50,0,0))
        for v in bm.verts: v.co+=v.normal*noise.noise(v.co*22+o)*.03
        bm.transform(Matrix.Diagonal((R.uniform(1.1,2.2),.6,.45,1))); put(bm,(R.uniform(0,W),y%W,.075),R.choice(g),True)
elif kind=='tide':
    ms=[mat(f's{i}',c) for i,c in enumerate((0x6d9ca0,0x639297,0x79a8ab))]; dk=mat('d',0x41696c); st=mat('st',0x9fb7ba)
    # 콘크리트 판: 가운데가 들어가고 볼트 구멍이 있다
    for r in range(2):
        for c in range(2):
            cx,cy=c*1.25+.625+(.0 if r else .625),r*1.25+.625; put(stone(1.225,1.225,.14,.02,.003,.12),(cx%W,cy,0),R.choice(ms))
            for sx in (-1,1):
                for sy in (-1,1):
                    bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=True,segments=20,radius1=.036,radius2=.03,depth=.03); put(bm,((cx+sx*.42)%W,cy+sy*.42,.075),st)
                    bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=True,segments=6,radius1=.017,radius2=.017,depth=.03); put(bm,((cx+sx*.42)%W,cy+sy*.42,.09),dk)
            for k in (-1,0,1): put(stone(.62,.05,.04,.012,.001,0),(cx%W,cy+k*.13,.075),dk if k else ms[0])
elif kind=='fsand':
    ground(.03,mat('sand',back,vary=.25),.03)
    ms=[mat(f's{i}',c) for i,c in enumerate((0xc2a677,0xb79a6c,0xcbb083))]
    # 모래에 반쯤 묻힌 돌판 길
    for r in range(5):
        for c in range(5):
            if R.random()<.4: continue
            x,y=c*.8+.4+R.uniform(-.05,.05),r*.8+.4+R.uniform(-.05,.05); b=stone(R.uniform(.6,.76),R.uniform(.6,.76),.1,.02,.006,.6)
            b.transform(Matrix.Rotation(R.uniform(-.07,.07),4,'Z')@Matrix.Rotation(R.uniform(-.05,.05),4,'X')@Matrix.Rotation(R.uniform(-.05,.05),4,'Y')); put(b,(x,y,wave(x,y)*.03+R.uniform(-.036,-.012)),R.choice(ms))
    pebbles(26,[mat('p1',0xd8c49a),mat('p2',0xcdb68a)],.012,.028,.012)
elif kind=='ftemple':
    ms=[mat(f's{i}',c,moss=0x8a915c) for i,c in enumerate((0xb9ae8c,0xada380,0xc2b896,0xa79f7d))]
    rows([.95,.7,.85,.65,.85],[4,5,4,5],ms,bev=.025,rough=.01,chip=.55,gap=.045)
    g=[mat('g1',0x6f8a3c),mat('g2',0x86a04a)]; ys=[0,.95,1.65,2.5,3.15]
    tufts([(R.uniform(0,W),R.choice(ys)+R.uniform(-.03,.03)) for _ in range(75)],g); pebbles(40,ms,.012,.03,.075)
elif kind=='ftide':
    ms=[mat(f's{i}',c) for i,c in enumerate((0xa9bcbc,0xa1b5b6,0xb1c3c3))]; dk=mat('dk',0x3d5254); st=mat('st',0x7d9294)
    # 콘크리트 판 두 줄마다 배수로 하나
    for r in range(2):
        for c in range(3):
            x,y=(c*W/3+W/6+r*W/6)%W,r*1.87+.935; put(stone(W/3-.025,1.845,.14,.018,.002,.25),(x,y,0),R.choice(ms))
            if (r+c)%2:
                for k in range(5): put(stone(.8,.022,.02,.006,.0005,0),(x,y-.36+k*.18,.07),st)
    for k in range(40): put(stone(.045,.2,.08,.008,.0003,0),(k*.1+.05,3.87,.02),st)
    for d in (-.115,.115): put(stone(W,.03,.1,.006,.0003,0),(W/2,3.87+d,.03),dk)
elif kind=='scoral':
    # 칠한 벽돌: 칠이 벗겨진 자리에 밝은 벽돌이 드러난다
    ms=[mat(f's{i}',c,rust=0xd9b3a2 if i==3 else None,vary=.5) for i,c in enumerate((0xcf847f,0xc87b76,0xd68d87,0xca807b))]
    H=W/10
    for q in range(10):
        for c in range(4):
            w=W/4; put(stone(w-.016,H-.016,.14,.012,.004,.12),((c*w+w/2+(q%2)*w/2)%W,q*H+H/2,R.uniform(-.007,.007)),R.choice(ms))
elif kind=='ssage':
    ms=[mat(f's{i}',c,vary=.45) for i,c in enumerate((0x5c7469,0x576e64,0x627b6f))]; rail=mat('rl',0x4a6056,vary=.4); bolt=mat('bt',0x93a59b)
    n=20; w=W/n
    for sheet in range(2):
        m=ms[sheet]
        for i in range(n//2):
            bm=bmesh.new(); pr=[(-.5,0),(-.32,0),(-.18,.055),(.18,.055),(.32,0),(.5,0)]
            v=[[bm.verts.new((px*w*1.001,y,pz+.03)) for px,pz in pr] for y in (-W/2,W/2)]
            for a in range(5): bm.faces.new((v[0][a],v[0][a+1],v[1][a+1],v[1][a]))
            put(bm,(((sheet*n//2+i)+.5)*w,W/2,0),ms[2] if i==4 and sheet else m)
        put(stone(.03,W*1.02,.05,.008,.0005,0),(sheet*W/2,W/2,.05),rail)
    for y in (.0,1.25):
        put(stone(W*1.02,.13,.06,.012,.0008,0),(W/2,y,.1),rail)
        for i in range(10):
            bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=True,segments=6,radius1=.022,radius2=.018,depth=.03); put(bm,(.125+i*.25,y,.14),bolt)
elif kind=='stower':
    ms=[mat(f's{i}',c,vary=.22) for i,c in enumerate((0xdce3ea,0xd3dbe3,0xe3e9ee))]; clip=mat('cl',0x8d99a5,vary=.4); band=mat('bd',0xa9b6c2,vary=.3)
    for q in range(4):
        for c in range(2):
            x,y=(c*1.25+.625+(q%2)*.625)%W,q*W/4+W/8; put(stone(1.225,W/4-.025,.12,.014,.0008,0),(x,y,0),R.choice(ms))
            for sx in (-1,1):
                for sy in (-1,1):
                    bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=True,segments=16,radius1=.02,radius2=.017,depth=.02); put(bm,((x+sx*.55)%W,y+sy*.245,.065),clip)
            if q==1: put(stone(.8,.06,.03,.01,.0004,0),(x,y,.062),band)
elif kind=='froad':
    # 보도블록: 가로 1m, 세로 0.5m를 반 칸씩 어긋나게. 가끔 배수 철망
    ms=[mat(f's{i}',c,vary=.55) for i,c in enumerate((0x707985,0x68717c,0x78818c,0x6c7681))]; dk=mat('dk',0x3b434c,vary=.4)
    for q in range(8):
        for c in range(4):
            x,y=(c+.5+(q%2)*.5)%W,q*.5+.25
            put(stone(.978,.478,.12,.014,.0035,.22),(x,y,R.uniform(-.008,.008)),R.choice(ms))
    for i in range(16): put(stone(.022,.34,.03,.006,.0003,0),(1.12+i*.05,2.25,.075),dk)
    for sy in (-1,1): put(stone(.86,.035,.04,.008,.0003,0),(1.5,2.25+sy*.185,.075),dk)
elif kind=='fforge':
    ms=[mat(f's{i}',c,rust=0x6e4630) for i,c in enumerate((0x5d5a56,0x565350,0x65615c))]; tr=mat('tr',0x7b7772,rust=0x7a5238); rv=mat('rv',0x8d8780); dk=mat('dk',0x35312e)
    for r in range(4):
        for c in range(2):
            x,y=(c*2+1+(r%2))%W,r+.5; put(stone(1.98,.98,.12,.012,.001,0),(x,y,0),R.choice(ms))
            for sx in (-1,1):
                for sy in (-1,1):
                    bm=bmesh.new(); bmesh.ops.create_uvsphere(bm,u_segments=12,v_segments=6,radius=.028); put(bm,((x+sx*.91)%W,y+sy*.41,.055),rv,True)
            if (r+c)%2:
                # 미끄럼 방지 돌기
                for i in range(13):
                    for j in range(6):
                        bm=bmesh.new(); bmesh.ops.create_uvsphere(bm,u_segments=10,v_segments=6,radius=.045); bm.transform(Matrix.Rotation(.785 if (i+j)%2 else -.785,4,'Z')@Matrix.Diagonal((1,.3,.28,1))); put(bm,((x-.78+i*.13)%W,y-.32+j*.13,.058),tr,True)
            else:
                for i in range(12): put(stone(.05,.6,.03,.012,.0005,0),((x-.72+i*.13)%W,y,.055),dk)
else:
    ms=[mat(f's{i}',c,rust=0x8a4320) for i,c in enumerate((0x6a4636,0x5f4034,0x744c39))]; iron=mat('i',0x4a4c52,rust=0x7a3c1e); rv=mat('rv',0x83796f)
    rows([.25]*10,[5,6],ms,bev=.012,rough=.006,chip=.2,gap=.016)
    for y in (0,1.25):
        put(stone(W,.15,.09,.012,.0012,0),(W/2,y,.1),iron)
        for i in range(10):
            bm=bmesh.new(); bmesh.ops.create_uvsphere(bm,u_segments=14,v_segments=8,radius=.024); put(bm,(.125+i*.25,y,.147),rv,True)
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1); w.node_tree.nodes['Background'].inputs[1].default_value=.86
l=bpy.data.lights.new('s','SUN'); l.energy=1.1; l.angle=.25; lo=bpy.data.objects.new('s',l); lo.rotation_euler=(-.75,-.35,0); bpy.context.collection.objects.link(lo)
ca=bpy.data.cameras.new('c'); ca.type='ORTHO'; ca.ortho_scale=W; co=bpy.data.objects.new('c',ca); co.location=(W/2,W/2,5); bpy.context.collection.objects.link(co); sc.camera=co
sc.render.engine='CYCLES'; sc.cycles.samples=24; sc.cycles.use_denoising=True; sc.cycles.max_bounces=3
sc.render.resolution_x=sc.render.resolution_y=1024; sc.view_settings.view_transform='Standard'; sc.render.filepath=f'{OUT}/wall_{kind}.png'
bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/wall_{kind}.blend',compress=True)
bpy.ops.render.render(write_still=True)
