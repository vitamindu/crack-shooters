"""맵 소품: 블렌더로 만들고 틈새 그늘을 꼭짓점 색에 구워 glb로 뽑는다"""
import bpy, bmesh, math, random, sys, os
from mathutils import Vector, Matrix, noise
OUT=sys.argv[-1]; which=sys.argv[-2]
R=random.Random(7)
def srgb(h):
    c=[(h>>s&255)/255 for s in (16,8,0)]
    return [x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c]
class Model:
    def __init__(s,name): s.name=name; s.bm=bmesh.new(); s.col=s.bm.loops.layers.float_color.new('Col'); s.glow=[]
    def add(s,bm,color,edge=None,bevel=0,segs=1,jit=0.06,mat=None,warp=0,smooth=False,grad=None,core=False):
        """bm을 색칠해 합친다. 모서리는 닳은 색(edge)"""
        ef0=()
        if isinstance(bm,tuple): bm,ef0=bm
        if mat: bm.transform(mat)
        bm.normal_update()
        ef=set(ef0)
        if bevel:
            es=[e for e in bm.edges if e.is_manifold and e.calc_face_angle(0)>.6]
            r=bmesh.ops.bevel(bm,geom=es,offset=bevel,segments=segs,profile=.5,affect='EDGES',clamp_overlap=True)
            ef=set(r['faces'])
        if warp:
            for v in bm.verts: v.co+=noise.noise_vector(v.co*3.1+Vector((s.bm.verts.__len__()*.37,0,0)))*warp
        bm.normal_update()
        c=Vector(srgb(color)); e=Vector(srgb(edge)) if edge else c*1.35
        t=1+R.uniform(-jit,jit)
        ids=[f.index for f in bm.faces]
        m={}
        for v in bm.verts: m[v]=s.bm.verts.new(v.co)
        for f in bm.faces:
            try: nf=s.bm.faces.new([m[v] for v in f.verts])
            except ValueError: continue
            nf.smooth=smooth
            base=(e if f in ef else c)*t
            for l in nf.loops:
                k=base*(1+noise.noise(l.vert.co*5)*.12)
                if grad: k=k*grad(l.vert.co)
                l[s.col]=(k.x,k.y,k.z,.5 if core else 1)
        bm.free()
    def build(s):
        me=bpy.data.meshes.new(s.name); s.bm.normal_update(); s.bm.to_mesh(me); s.bm.free()
        o=bpy.data.objects.new(s.name,me); bpy.context.collection.objects.link(o); return o
def box(w,d,h,cuts=(0,0,0)):
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1,matrix=Matrix.Diagonal((w,d,h,1)))
    for ax,n in enumerate(cuts):
        L=(w,d,h)[ax]
        for i in range(1,n+1):
            p=Vector((0,0,0)); p[ax]=-L/2+L*i/(n+1); nn=Vector((0,0,0)); nn[ax]=1
            bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=p,plane_no=nn)
    return bm
def lathe(prof,n=12,wob=0,cap=True):
    bm=bmesh.new(); rings=[]
    for r,z in prof:
        rings.append([bm.verts.new((math.cos(a)*r*(1+wob*noise.noise(Vector((math.cos(a)*2,math.sin(a)*2,z*3)))),math.sin(a)*r,z)) for a in (2*math.pi*i/n for i in range(n))])
    for a,b in zip(rings,rings[1:]):
        for i in range(n): bm.faces.new((a[i],a[(i+1)%n],b[(i+1)%n],b[i]))
    if cap: bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    return bm
T=Matrix.Translation
def plank(L,w,t,b,seg=1,caps=False,vert=False):
    """앞(-y)과 옆만 있는 판자. 긴 모서리만 깎는다. 반환: (도형, 깎인 면)"""
    bm=bmesh.new(); pr=[(-w/2,t/2),(-w/2,-t/2+b),(-w/2+b,-t/2),(w/2-b,-t/2),(w/2,-t/2+b),(w/2,t/2)]
    if not b: pr=[pr[0],(-w/2,-t/2),(w/2,-t/2),pr[5]]
    rows=[[bm.verts.new((x,y,z) if vert else (z,y,-x)) for x,y in pr] for z in (-L/2+L*i/seg for i in range(seg+1))]
    edge=[]
    for a,c in zip(rows,rows[1:]):
        for i in range(len(pr)-1):
            f=bm.faces.new((a[i],a[i+1],c[i+1],c[i]))
            if b and i in (1,3): edge.append(f)
    if caps: bm.faces.new(rows[0][::-1]); bm.faces.new(rows[-1])
    return bm,edge
def Rz(a): return Matrix.Rotation(a,4,'Z')
def Rx(a): return Matrix.Rotation(a,4,'X')
def Ry(a): return Matrix.Rotation(a,4,'Y')
WOOD,WOODE=0xa8733f,0xdcb57d; FRAME,FRAMEE=0x7d5130,0xc49460; IRON,IRONE=0x5a6169,0x8b939c
def crate(name,w=1.2,d=1.2,h=1.2,cloth=False):
    m=Model(name); p=.13; t=.045
    m.add(box(w-.14,d-.14,h-.1),0x2e1a0d,mat=T((0,0,h/2)),core=True)
    # 네 옆면: 세로 판자 + 테두리 + 대각선 버팀목
    for k in range(4):
        L=(w if k%2==0 else d); D=(d if k%2==0 else w)
        M=Rz(k*math.pi/2)@T((0,-D/2,h/2)); n=max(3,round((L-.1)/.2)); pw=(L-.1)/n
        for i in range(n):
            x=-L/2+.05+pw*(i+.5)
            m.add(plank(h-.12,pw-.012,t,.009,1,vert=True),R.choice([0xa8733f,0x9b6636,0xb57f49,0xa36d3b]),0xdcb57d,jit=.12,mat=M@T((x,.045+R.uniform(-.006,.004),0))@Ry(R.uniform(-.008,.008)),warp=.005)
        for z in (-h/2+p/2,h/2-p/2): m.add(plank(L-.02,p,t,.013,2),FRAME,FRAMEE,mat=M@T((0,.018,z)),warp=.005)
        for x in (-L/2+p/2,L/2-p/2): m.add(plank(h-2*p,p,t,.013,1,vert=True),FRAME,FRAMEE,mat=M@T((x,.016,0)),warp=.004)
        iw,ih=L-2*p,h-2*p; ang=math.atan2(ih,iw)*(1 if k%2 else -1); ln=math.hypot(iw,ih)-.13
        m.add(plank(ln,.115,.03,.011,1,True),0x8b5b35,FRAMEE,mat=M@T((0,.018,0))@Ry(ang),warp=.004)
        for sx in (-1,1):
            for sz in (-1,1):
                m.add(plank(.17,.055,.012,0),IRON,IRONE,mat=M@T((sx*(L/2-.085),-.008,sz*(h/2-.05))))
                m.add(plank(.17,.055,.012,0,vert=True),IRON,IRONE,mat=M@T((sx*(L/2-.027),-.0085,sz*(h/2-.085))))
                for a,b in ((.12,.05),(.027,.135)):
                    bm=bmesh.new(); v=[bm.verts.new(q) for q in ((-.013,0,-.013),(.013,0,-.013),(.013,0,.013),(-.013,0,.013),(0,-.011,0))]
                    for q in range(4): bm.faces.new((v[q],v[(q+1)%4],v[4]))
                    m.add(bm,IRONE,mat=M@T((sx*(L/2-a),-.014,sz*(h/2-b))))
    # 뚜껑: 짧은 쪽으로 판자를 나란히. 위(+z)가 앞이 되게 눕힌다
    n=max(3,round(d/.2)); pw=(d-.04)/n
    for i in range(n): m.add(plank(w-.04,pw-.012,t,.009,2),R.choice([0xb57f49,0xa8733f,0xbb8750]),0xdcb57d,jit=.12,mat=T((0,-d/2+.02+pw*(i+.5),h-.02+R.uniform(-.006,.004)))@Rx(-math.pi/2),warp=.005)
    o=m.build()
    if not cloth: return o
    # 덮개 천: 진짜 천처럼 떨어뜨려 접힌 모양을 만든다
    col=o.copy(); col.data=bpy.data.meshes.new('c'); bm=box(w+.03,d+.03,h+.03); bm.transform(T((0,0,h/2+.005))); bm.to_mesh(col.data); bm.free(); bpy.context.collection.objects.link(col)
    bpy.context.view_layer.objects.active=col; col.modifiers.new('c','COLLISION'); col.collision.thickness_outer=.012; col.collision.cloth_friction=25
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=34,y_subdivisions=34,size=1,location=(.05,-.07,h+.05),rotation=(0,0,.13)); c=bpy.context.object; c.scale=(w*1.42,d*1.38,1); bpy.ops.object.transform_apply(scale=True)
    cm=c.modifiers.new('cloth','CLOTH'); cm.settings.quality=8; cm.settings.mass=.35; cm.settings.bending_stiffness=.6; cm.collision_settings.distance_min=.012; cm.point_cache.frame_end=70
    for f in range(1,71): bpy.context.scene.frame_set(f)
    ev=c.evaluated_get(bpy.context.evaluated_depsgraph_get()); bm=bmesh.new(); bm.from_mesh(ev.to_mesh()); bm.transform(c.matrix_world)
    for v in bm.verts:
        # 판정 상자 밖으로 6cm 넘게 나오지 않게 붙인다
        for ax,L in ((0,w),(1,d)): v.co[ax]=max(-L/2-.06,min(L/2+.06,v.co[ax]))
    me=bpy.data.meshes.new('t'); bm.to_mesh(me); bm.free(); t2=bpy.data.objects.new('t',me); bpy.context.collection.objects.link(t2)
    dm=t2.modifiers.new('d','DECIMATE'); dm.ratio=.32; ev=t2.evaluated_get(bpy.context.evaluated_depsgraph_get())
    m2=Model(name); bm=bmesh.new(); bm.from_mesh(o.data); 
    lay=bm.loops.layers.float_color['Col']; vm={v:m2.bm.verts.new(v.co) for v in bm.verts}
    for f in bm.faces:
        nf=m2.bm.faces.new([vm[v] for v in f.verts])
        for a,b in zip(nf.loops,f.loops): a[m2.col]=b[lay]
    bm.free(); bm=bmesh.new(); bm.from_mesh(ev.to_mesh())
    m2.add(bm,0xc9a26a,jit=0,smooth=True)
    for x in (o,col,c,t2): bpy.data.objects.remove(x)
    return m2.build()
def pot(name,h=.75,broken=False):
    m=Model(name); s=h/.75
    pr=[(.12,0),(.15,.02),(.235,.16),(.26,.3),(.245,.42),(.17,.55),(.115,.61),(.11,.655),(.15,.7),(.165,.72),(.16,.745),(.125,.75),(.1,.7),(.09,.6)]
    pr=[(r*s,z*s) for r,z in pr]
    dark=lambda c: .35 if c.z>.58*s and c.xy.length<.102*s else 1
    m.add(lathe(pr,16,.03),0xcf7a50,jit=0,smooth=True,grad=lambda c:dark(c)*(.82+.25*min(1,c.z/s/.5)))
    for z,r,c in ((.335,.263,0xe2b36a),(.385,.256,0x5a2c1c),(.21,.257,0x5a2c1c)):
        m.add(lathe([(r*s-.012,z*s-.017*s),(r*s+.003,z*s-.014*s),(r*s+.002,z*s+.014*s),(r*s-.016,z*s+.017*s)],16,.0,False),c,smooth=False)
    for sx in (-1,1):
        P=[Vector((sx*x*s,0,z*s)) for x,z in ((.12,.645),(.2,.655),(.255,.6),(.262,.52),(.225,.46))]
        bm=bmesh.new(); rs=[]
        for i,q in enumerate(P):
            d=(P[min(i+1,4)]-P[max(i-1,0)]).normalized(); u=Vector((0,1,0)); v=d.cross(u)
            rs.append([bm.verts.new(q+(u*math.cos(a)*.024+v*math.sin(a)*.017)*s) for a in (math.tau*k/6 for k in range(6))])
        for a,b in zip(rs,rs[1:]):
            for i in range(6): bm.faces.new((a[i],a[(i+1)%6],b[(i+1)%6],b[i]))
        bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
        m.add(bm,0xc26d45,smooth=True,jit=0)
    return m.build()
ST,STE=0xa79c82,0xd8cfb4; GOLD,GOLDE=0xd9a22e,0xffe08a
def brazier(name):
    m=Model(name); g=[]
    m.add(box(.78,.78,.1),ST,STE,.022,2,warp=.008,mat=T((0,0,.05)))
    m.add(box(.6,.6,.1),ST,STE,.02,2,warp=.008,mat=T((0,0,.14)))
    m.add(lathe([(.25,.18),(.17,.24),(.155,.34),(.2,.42)],8),ST,STE,.01,warp=.006)
    m.add(lathe([(.21,.33),(.21,.37)],8),GOLD,GOLDE,.008)
    m.add(lathe([(.18,.4),(.36,.47),(.47,.6),(.5,.68),(.455,.68),(.4,.6),(.3,.56)],16),0x8d8268,STE,.0,warp=.005,grad=lambda c:.35 if c.xy.length<.44 and c.z>.55 else 1)
    m.add(lathe([(.485,.62),(.52,.63),(.525,.69),(.45,.695)],16,0,False),GOLD,GOLDE,.004)
    for k in range(8): m.add(box(.055,.03,.075),GOLD,GOLDE,.01,mat=Rz(k*math.tau/8)@T((0,-.5,.565))@Rx(-.35))
    for k in range(9):
        a=k*2.4; r=.09+.024*k
        bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=1,radius=.1+R.uniform(-.02,.03)); m.add(bm,R.choice([0x2a1a14,0x3b1f14,0xff7a1c,0xd9480f]),warp=.03,mat=T((math.cos(a)*r,math.sin(a)*r,.63)))
    f=Model(name+'_glow')
    for k,(r,h,x,y,c) in enumerate(((.24,.72,0,0,0xff7a18),(.13,.5,.02,.01,0xffc34a),(.12,.42,.2,.06,0xff6a12),(.11,.36,-.17,.1,0xff7a18),(.1,.33,-.04,-.2,0xff6a12))):
        pr=[(r*.55,0),(r,h*.2),(r*.8,h*.45),(r*.4,h*.75),(.006,h)]
        bm=lathe(pr,8); 
        for v in bm.verts: q=v.co.z/h; v.co.x+=math.sin(q*4+k*2)*.05*q; v.co.y+=math.cos(q*5+k)*.05*q; 
        f.add(bm,c,jit=0,mat=T((x,y,.66)),grad=(lambda h:lambda c:.75+.6*max(0,1-(c.z-.66)/h))(h))
    return [m.build(),f.build()]
def palm(name,H=6.2):
    m=Model(name); n=17; pts=[]
    for i in range(n+1):
        q=i/n; pts.append(Vector((.95*q*q,.12*math.sin(q*3),H*q)))
    for i in range(n):
        a,b=pts[i],pts[i+1]; d=(b-a); q=i/n; r=.25*(1-.5*q)+(.1*(1-q*9) if q<.11 else 0); L=d.length
        # 잎이 떨어진 자리가 겹겹이 남은 줄기
        M=T(a)@d.to_track_quat('Z','Y').to_matrix().to_4x4()@Rz(i*.45)
        m.add(lathe([(r*.86,-.02),(r*.9,L*.45),(r*1.17,L*.9),(r*.95,L*1.02)],9,.12),R.choice([0xa67a50,0xb3885c,0x986c45]),jit=.1,mat=M,warp=.012,grad=lambda c:1)
    top=pts[-1]
    m.add(lathe([(.1,-.25),(.2,-.02),(.19,.16),(.06,.34)],8),0x6b7a35,mat=T(top),warp=.02)
    for k in range(5):
        bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=1,radius=.105); m.add(bm,R.choice([0x6b3f1e,0x7d4b22]),mat=T(top+Vector((math.cos(k*1.256)*.21,math.sin(k*1.256)*.21,-.12-R.random()*.06))))
    for k in range(15):
        a=k*2.39996; tier=k/15; el=.95-tier*1.25; ln=2.55-.45*abs(tier-.5)+R.uniform(-.15,.15)
        # 가운데 대가 휘어지고 양옆 작은 잎이 갈라져 늘어진 잎
        seg=8; bm=bmesh.new(); c0=Vector((0,0,0)); dr=el; C=[c0]
        for i in range(seg):
            dr-=.17+.045*i; C.append(C[-1]+Vector((math.cos(dr),0,math.sin(dr)))*(ln/seg))
        V=[]
        for i,c in enumerate(C):
            q=i/seg; w=.4*math.sin(math.pi*min(1,(q*.86+.12)))**.75
            V.append((c,w,q))
        for i in range(seg):
            (c,w,q),(e,w2,q2)=V[i],V[i+1]
            for sd in (-1,1):
                # 톱니처럼 갈라진 가장자리
                t0=c+Vector((0,0,.03)); t1=e+Vector((0,0,.03))
                o0=c.lerp(e,.42)+Vector((0,sd*w,-.16*w-.05)); o1=c.lerp(e,1.32)+Vector((0,sd*w2*.98,-.2*w2-.07))
                vs=[bm.verts.new(x) for x in (t0,t1,o1,o0)]
                bm.faces.new(vs if sd>0 else vs[::-1])
        for v in bm.verts: v.co.z+=noise.noise(v.co*2+Vector((k,0,0)))*.05
        dup=bmesh.ops.duplicate(bm,geom=bm.faces[:]); bmesh.ops.reverse_faces(bm,faces=[g for g in dup['geom'] if isinstance(g,bmesh.types.BMFace)]); [setattr(g.co,'z',g.co.z-.025) for g in dup['geom'] if isinstance(g,bmesh.types.BMVert)]
        col=R.choice([0x7fb84a,0x72ac42,0x90c556]) if tier<.8 else 0x9a8a42
        m.add(bm,col,jit=.1,mat=T(top+Vector((0,0,.12)))@Rz(a),grad=(lambda t:lambda c:.78+.3*min(1,(c-t).length/2))(top))
    # 화분 자리 돌
    for k in range(9):
        a=k*math.tau/9; bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=2,radius=.17); m.add(bm,ST,warp=.05,mat=T((math.cos(a)*.52,math.sin(a)*.52,.05))@Matrix.Diagonal((1.15,1,.75,1)))
    return m.build()
def idol(name):
    """SUNSHRINE 제단 위 황금 태양상(직접 디자인: 해를 받친 두 날개)"""
    m=Model(name)
    m.add(box(2.4,2.4,.16,(3,3,0)),ST,STE,.03,2,warp=.012,mat=T((0,0,.08)))
    m.add(box(2.05,2.05,.2,(3,3,0)),ST,STE,.03,2,warp=.012,mat=T((0,0,.26)))
    for k in range(4):
        for i in range(5): m.add(box(.26,.05,.1),GOLD,GOLDE,.012,mat=Rz(k*math.pi/2)@T((-.76+i*.38,-1.03,.27)))
    # 위로 좁아지는 기둥: 층마다 돌띠와 금띠
    z=.36; w=1.3
    for i in range(4):
        h=.4; bm=box(w,w,h)
        for v in bm.verts:
            if v.co.z>0: v.co.x*=.92; v.co.y*=.92
        m.add(bm,0xb9a67c,STE,.03,2,warp=.008,mat=T((0,0,z+h/2)))
        for k in range(4):
            m.add(box(w*.36,.05,h*.5),GOLD,GOLDE,.02,mat=Rz(k*math.pi/2)@T((0,-w/2+.03,z+h*.5)))
        z+=h; w*=.92
        m.add(box(w+.1,w+.1,.075),GOLD,GOLDE,.016,2,mat=T((0,0,z+.03))); z+=.06
    c=Vector((0,0,z+1.0))
    face=Rx(math.pi/2)
    for s in (-1,1):
        F=T(c)@Rz(0 if s<0 else math.pi)@face
        m.add(lathe([(.62,-.02),(.62,.1),(.55,.15),(.5,.1),(.44,.11),(.3,.2),(.12,.25),(.01,.26)],24),GOLD,GOLDE,mat=F,smooth=False)
        for k in range(12): m.add(box(.075,.05,.075),0xb5361f,0xff7a50,.02,mat=F@Rz(k*math.tau/12)@T((.495,0,.12))@Rz(.785))
    for k in range(16):
        a=k*math.tau/16; L=.5 if k%2==0 else .3
        bm=bmesh.new(); v=[bm.verts.new(p) for p in ((-.1,-.06,0),(.1,-.06,0),(.1,.06,0),(-.1,.06,0),(0,0,L))]
        for f in ((3,2,1,0),(0,1,4),(1,2,4),(2,3,4),(3,0,4)): bm.faces.new([v[i] for i in f])
        m.add(bm,GOLD if k%2==0 else 0xc48c22,GOLDE,.008,mat=T(c)@Ry(a)@T((0,0,.62)))
    for s in (-1,1):
        for i in range(6):
            L=1.15-.13*i; bm=box(L,.09,.17,(3,0,0))
            for v in bm.verts:
                q=(v.co.x+L/2)/L; v.co.z*=1-.72*q; v.co.z+=.42*q*q
            M=T((s*(.3),0,z+.12+.17*i))@(Rz(math.pi) if s<0 else Matrix())@Ry(-.18-.1*i)@T((L/2,0,0))
            m.add(bm,GOLD if i%2 else 0xc9952a,GOLDE,.014,mat=M)
    m.add(lathe([(.32,0),(.36,.1),(.24,.3),(.2,.5)],10),GOLD,GOLDE,.012,mat=T((0,0,z)))
    return m.build()
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=48; sc.cycles.device='CPU'
w=bpy.data.worlds.new('w'); sc.world=w; w.light_settings.distance=.55
r={'crate':lambda:crate('crate'),'crate_long':lambda:crate('crate_long',2.4,1.2,1.2),'crate_cloth':lambda:crate('crate_cloth',1.4,1.4,1.4,True),'pot':lambda:pot('pot',.85),'pot_small':lambda:pot('pot_small',.55),'brazier':lambda:brazier('brazier'),'palm':lambda:palm('palm'),'idol':lambda:idol('idol')}[which]()
objs=r if isinstance(r,list) else [r]
if which in('palm','idol'): w.light_settings.distance=1.2
o=objs[0]; me=o.data
ao=me.color_attributes.new('AO','FLOAT_COLOR','CORNER'); me.color_attributes.active_color=ao
bpy.ops.mesh.primitive_plane_add(size=20); pl=bpy.context.object
mt=bpy.data.materials.new('m'); mt.use_nodes=True; me.materials.append(mt)
bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
for x in objs[1:]: x.hide_render=True
if len(objs)>1: objs[1].hide_render=True
bpy.ops.object.bake(type='AO',target='VERTEX_COLORS')
bpy.data.objects.remove(pl)
from mathutils.bvhtree import BVHTree
bv=BVHTree.FromPolygons([v.co for v in me.vertices],[q.vertices[:] for q in me.polygons])
def buried(q):
    # 다른 부품에 완전히 파묻혀 절대 안 보이는 면(안쪽 심은 틈으로 보이므로 남긴다)
    if me.color_attributes['Col'].data[q.loop_start].color[3]<.9: return False
    if any(me.color_attributes['AO'].data[i].color[0]>=.02 for i in q.loop_indices): return False
    n=q.normal; ps=[q.center]+[q.center.lerp(me.vertices[i].co,t) for i in q.vertices for t in (.4,.8)]
    return all(bv.ray_cast(x+n*.0008,n,.12)[0] is not None for x in ps)
hid=[buried(q) for q in me.polygons]
C=me.color_attributes['Col'].data; A=me.color_attributes['AO'].data
for c,a in zip(C,A):
    k=max(.0,min(1,a.color[0])); k=(.62 if which=='palm' else .55)+(.38 if which=='palm' else .45)*k**1.1
    c.color=(c.color[0]*k,c.color[1]*k*(.985+.015*k),c.color[2]*k,1)
me.color_attributes.remove(me.color_attributes['AO'])
bm=bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm,geom=[bm.faces[i] for i,x in enumerate(hid) if x],context='FACES'); bm.to_mesh(me); bm.free()
for x in objs:
    x.data.color_attributes.active_color=x.data.color_attributes['Col']; x.data.color_attributes.render_color_index=0
print('TRIS',which,sum(len(p.vertices)-2 for x in objs for p in x.data.polygons))
bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/{which}.blend',compress=True)
bpy.ops.export_scene.gltf(filepath=f'{OUT}/{which}.glb',export_vertex_color='ACTIVE',export_all_vertex_colors=False,export_materials='NONE',export_normals=True)
