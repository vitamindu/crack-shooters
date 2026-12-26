"""실사 느낌 모래 바닥(4m, 이어 붙음): 바람결·모래알·모래에 묻힌 닳은 돌판을 높낮이로 만들어 블렌더로 찍는다
python sand.py <출력 폴더> [픽셀=2048] [돌판=1]"""
import bpy,sys,math,numpy as np
OUT=sys.argv[1]; N=int(sys.argv[2]) if len(sys.argv)>2 else 2048; ST=int(sys.argv[3]) if len(sys.argv)>3 else 1
W=4.0; rng=np.random.default_rng(5); px=W/N
f=np.hypot(*np.meshgrid(np.fft.fftfreq(N,px),np.fft.fftfreq(N,px)))
def noise(lo,hi,p=1.0):
    """파장 lo~hi(m) 사이의 이어지는 잡음, 표준편차 1"""
    s=np.fft.fft2(rng.standard_normal((N,N))); m=np.where((f>1/hi)&(f<1/lo),1/np.maximum(f,1e-6)**p,0); a=np.fft.ifft2(s*m).real; return a/a.std()
y,x=np.mgrid[0:N,0:N]*px
sm=lambda a,b,v:(lambda t:t*t*(3-2*t))(np.clip((v-a)/(b-a),0,1))
big=noise(.7,4,1.6); mid=noise(.12,.8,1.5)
# 바람결: 갈라지고 합쳐지는 비대칭 물결. 곳곳에서 옅어진다
ph=2*np.pi*(30*y+5*x)/W+1.9*noise(.5,4,1.7)+.7*noise(.15,.5,1.4)
u=(ph/(2*np.pi))%1; rip=np.where(u<.7,sm(0,.7,u),1-sm(.7,1,u)); amt=.25+.75*sm(-.6,.9,noise(.6,3,1.6))
rip=np.fft.ifft2(np.fft.fft2(rip)*np.exp(-(f*.009)**2*8)).real
sand=.010*big+.0035*mid+.0075*rip*amt+.0011*noise(.012,.07,.8)
grain=noise(px*2,.009,.2)
stone=np.full((N,N),-1.); sid=np.zeros((N,N)); tone=np.zeros((N,N))
if ST:
    ed=noise(.08,.5,1.6)*.006+noise(.012,.08,1)*.0018; k=0
    for r in range(5):
        for c in range(5):
            if rng.random()<.66: continue
            k+=1; cx,cy=c*.8+.4+rng.uniform(-.06,.06),r*.8+.4+rng.uniform(-.06,.06); hw,hh=rng.uniform(.29,.38,2); a=rng.uniform(-.09,.09)
            dx=(x-cx+W/2)%W-W/2; dy=(y-cy+W/2)%W-W/2; ux=dx*math.cos(a)+dy*math.sin(a); uy=-dx*math.sin(a)+dy*math.cos(a)
            q=.06; qx=np.abs(ux)-hw+q; qy=np.abs(uy)-hh+q
            d=np.hypot(np.maximum(qx,0),np.maximum(qy,0))+np.minimum(np.maximum(qx,qy),0)-q+ed
            for _ in range(rng.integers(1,3)): # 깨져 나간 귀퉁이
                th=rng.uniform(0,6.28); n=(math.cos(th),math.sin(th)); d=np.maximum(d,ux*n[0]+uy*n[1]-rng.uniform(.27,.36)+ed*1.4)
            h=rng.uniform(.016,.03)+ux*rng.uniform(-.045,.045)+uy*rng.uniform(-.045,.045)-.03*sm(-.035,.012,d)-.06*sm(0,.02,d)
            if rng.random()<.6: # 금
                th=rng.uniform(0,3.14); cr=np.abs(ux*math.cos(th)+uy*math.sin(th)+ed*2.2-rng.uniform(-.08,.08)); h-=.014*(1-sm(.0,.007,cr))
            w=d<.02; up=w&(h>stone); stone[up]=h[up]; sid[up]=k; tone[up]=rng.uniform(-.07,.07)
    stone+=np.where(stone>-.5,.0011*noise(.05,.4,1.5)+.00035*noise(.006,.03,.6)-.002*sm(1.9,2.8,noise(.012,.05,.6)),0)
d=stone-sand; H=np.maximum(sand,stone); H=np.where(d>-.004,np.where(d<.004,(sand+stone)/2+.002+(d*d)/.016,H),H)
top=sm(-.0015,.0035,d+.0016*noise(.004,.03,.6)); dust=sm(-.2,1.5,noise(.04,.5,1.2)+.35*noise(.006,.04,.7))*.45
lin=lambda h:np.array([((v/255+.055)/1.055)**2.4 for v in (h>>16&255,h>>8&255,h&255)])
S=lin(0xd3bd95)[None,None]*(1+.05*big+.035*mid)[...,None]*(1+np.array([.0,-.012,-.035])*noise(.5,4,1.5)[...,None])
S=S*(1+.10*grain)[...,None]; trough=(1-rip)*amt; S*=(1-.10*trough)[...,None]
sp=rng.random((N,N)); sp=np.where(sp>.988,-.42,np.where(sp<.012,.28,0)); S*=(1+sp)[...,None]
R=lin(0xc0ab88)[None,None]*(1+tone+.10*noise(.05,.6,1.2)+.035*noise(.006,.05,.6)+.05*grain)[...,None]
R*=(1-.1*sm(.9,2.2,noise(.02,.12,.8)))[...,None]
m=(top*(1-dust))[...,None]; C=np.clip(S*(1-m)+R*m,0,1); H=H+np.where(top>.5,.0,.00055*grain)
# 1024칸 그물에 큰 높낮이, 나머지는 요철로
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
def img(name,a,cs):
    i=bpy.data.images.new(name,N,N,float_buffer=True,is_data=cs); b=np.ones((N,N,4),'f'); b[...,:3]=a if a.ndim==3 else a[...,None]; i.pixels.foreach_set(b.ravel()); i.update(); return i
G=N//2; hh=np.pad(H[::2,::2],((0,1),(0,1)),mode='wrap'); gy,gx=np.mgrid[0:G+1,0:G+1]*(W/G)
co=np.stack([gx,gy,hh],-1).reshape(-1,3); idx=np.arange((G+1)**2).reshape(G+1,G+1); q=np.stack([idx[:-1,:-1],idx[:-1,1:],idx[1:,1:],idx[1:,:-1]],-1).reshape(-1,4)
me=bpy.data.meshes.new('g'); me.vertices.add(len(co)); me.vertices.foreach_set('co',co.ravel()); me.loops.add(q.size); me.loops.foreach_set('vertex_index',q.ravel()); me.polygons.add(len(q)); me.polygons.foreach_set('loop_start',np.arange(0,q.size,4)); me.update(); me.shade_smooth()
mt=bpy.data.materials.new('m'); mt.use_nodes=True; n=mt.node_tree; b=n.nodes['Principled BSDF']; b.inputs['Roughness'].default_value=1; b.inputs['Specular IOR Level'].default_value=0
tc=n.nodes.new('ShaderNodeNewGeometry'); mp=n.nodes.new('ShaderNodeVectorMath'); mp.operation='SCALE'; mp.inputs['Scale'].default_value=1/W; n.links.new(tc.outputs['Position'],mp.inputs[0])
for a,o in ((img('c',C,True),'c'),(img('h',(H-H.min())/.1,True),'h')):
    t=n.nodes.new('ShaderNodeTexImage'); t.image=a; n.links.new(mp.outputs[0],t.inputs[0])
    if o=='c': n.links.new(t.outputs[0],b.inputs['Base Color'])
    else: bu=n.nodes.new('ShaderNodeBump'); bu.inputs['Distance'].default_value=.1; bu.inputs['Strength'].default_value=.8; n.links.new(t.outputs[0],bu.inputs['Height']); n.links.new(bu.outputs[0],b.inputs['Normal'])
me.materials.append(mt)
for dx in (-W,0,W):
    for dy in (-W,0,W): o=bpy.data.objects.new('g',me); o.location=(dx,dy,0); bpy.context.collection.objects.link(o)
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1); w.node_tree.nodes['Background'].inputs[1].default_value=.55
l=bpy.data.lights.new('s','SUN'); l.energy=2.3; l.angle=.03; lo=bpy.data.objects.new('s',l); lo.rotation_euler=(-1.0,-.35,0); bpy.context.collection.objects.link(lo)
ca=bpy.data.cameras.new('c'); ca.type='ORTHO'; ca.ortho_scale=W; c=bpy.data.objects.new('c',ca); c.location=(W/2,W/2,5); bpy.context.collection.objects.link(c); sc.camera=c
sc.render.engine='CYCLES'; sc.cycles.samples=12; sc.cycles.use_denoising=False; sc.cycles.max_bounces=2; sc.render.resolution_x=sc.render.resolution_y=N; sc.view_settings.view_transform='Standard'
sc.render.filepath=f'{OUT}/wall_fsand{'' if ST else '0'}.png'; bpy.ops.render.render(write_still=True)
