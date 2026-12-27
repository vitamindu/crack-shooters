"""하늘 그림: 구름을 높이 뜬 판에 만들어 올려다본 모습으로 펼친다. python sky.py <출력 폴더>
가로 = 방위(이어짐), 세로 = 위가 머리 위, 아래가 지평선. 색은 화면에 보이는 그대로"""
import numpy as np,sys,os
from PIL import Image
OUT=sys.argv[1]; W,H=2048,512; N=2048
def tile(seed,p,lo=2,hi=512):
    r=np.random.default_rng(seed); fx,fy=np.meshgrid(np.fft.fftfreq(N,1/N),np.fft.fftfreq(N,1/N)); f=np.hypot(fx,fy)
    a=np.fft.ifft2(np.fft.fft2(r.standard_normal((N,N)))*np.where((f>=lo)&(f<hi),1/np.maximum(f,1)**p,0)).real; return a/a.std()
def samp(t,x,y):
    x=(x%1)*N; y=(y%1)*N; i=np.floor(x).astype(int); j=np.floor(y).astype(int); u=x-i; v=y-j; i%=N; j%=N; k=(i+1)%N; l=(j+1)%N
    return (t[j,i]*(1-u)+t[j,k]*u)*(1-v)+(t[l,i]*(1-u)+t[l,k]*u)*v
sm=lambda a,b,v:(lambda t:t*t*(3-2*t))(np.clip((v-a)/(b-a),0,1))
c=lambda h:np.array([h>>16&255,h>>8&255,h&255],float)
u,e=np.meshgrid((np.arange(W)+.5)/W,(1-(np.arange(H)+.5)/H)*np.pi/2)
D=np.stack([-np.cos(2*np.pi*u)*np.cos(e),np.sin(e),np.sin(2*np.pi*u)*np.cos(e)],-1); SUN=np.array([28,42,22.]); SUN/=np.linalg.norm(SUN)
# 이름: 머리 위, 가운데, 지평선, 구름 밝은 쪽, 구름 그늘, 양, 크기, 해 색, 산 색, 산 높이(도), 씨앗
K=dict(day=(0x2f6ba8,0x6ba3cd,0xc3d7dc,0xf4f1ea,0x8fa6bb,.35,.085,0xfff0cc,0x7f9db3,3.2,3),
 desert=(0x3a78b0,0x84b0c9,0xe6d3a8,0xfbf0da,0xb9ab9a,1.0,.07,0xfff0c4,0xc2a274,4.5,8),
 temple=(0x2c7c8c,0x6fb0ae,0xd2dcb4,0xf6f3dc,0x86a79d,.25,.09,0xffefb8,0x5f8c72,6,21),
 tide=(0x3f6f98,0x7fa6bf,0xc4d3d9,0xeef3f5,0x76909f,-.05,.08,0xf6faff,0x7595a8,2.2,11),
 forge=(0x2a1613,0x54291f,0xc0592a,0x8e4a35,0x2c1715,-.35,.075,0xff9a50,0x2a1512,3.5,14))
for name,(z,m,h,lt,dk,cov,sc,sc2,hill,hh,seed) in K.items():
    big,fine=tile(seed,1.6,4,300),tile(seed+50,1.5,10,700)
    t=np.sin(e)[...,None]; g=c(h)+(c(m)-c(h))*sm(0,.34,t); g=g+(c(z)-c(m))*sm(.22,1,t)
    mu=(D@SUN); g+= (c(sc2)-g)*(.55*np.clip(mu,0,1)**14+.28*np.clip(mu,0,1)**4*.6)[...,None]
    k=sc/(D[...,1]+.13); px,py=D[...,0]*k+.3,D[...,2]*k+.6
    def dens(ox,oy): return samp(big,px+ox,py+oy)+.32*samp(fine,(px+ox)*2,(py+oy)*2)
    d=dens(0,0); a=sm(cov,cov+.75,d)
    # 해 쪽이 더 두꺼우면 그늘
    q=SUN[[0,2]]/np.hypot(*SUN[[0,2]]); th=sum(np.maximum(dens(q[0]*s,q[1]*s)-cov,0) for s in (.006,.014,.026))/3
    s=np.clip(1-np.exp(-(.1+.42*th+.12*np.maximum(d-cov-.5,0)))+.13*samp(fine,px*1.3+.2,py*1.3)*sm(.3,1,a)+.1*samp(big,px*2.1,py*2.1),0,1)[...,None]; cl=c(lt)+(c(dk)-c(lt))*s
    edge=((1-sm(.2,.9,a))*np.clip(mu,0,1)**5)[...,None]; cl=cl+(c(sc2)-cl)*edge*.5
    far=sm(.02,.2,D[...,1])[...,None]; cl=c(h)+(cl-c(h))*(.35+.65*far); a=(a*(.25+.75*far[...,0])*.95)[...,None]
    im=g*(1-a)+cl*a
    # 해
    disc=np.exp(-np.maximum(np.degrees(np.arccos(np.clip(mu,-1,1)))-1.5,0)**2/3)[...,None]*(.95-.6*a if name!='forge' else .35*(1-a)); im+= (np.array([255,250,235] if name!='forge' else [255,170,100])-im)*disc
    # 먼 산 두 겹
    az=np.linspace(0,2*np.pi,W,endpoint=False); r=np.random.default_rng(seed+9)
    for L,(amp,mixv) in enumerate(((1,.62),(.62,.3))):
        y=sum(np.sin(n*az+r.random()*6.28)/n**.9*r.uniform(.6,1.2) for n in range(3,60)); y=(y-y.min())/np.ptp(y); top=np.radians(hh*amp*(.25+.75*y))
        mk=np.clip((top[None]-e)/np.radians(.18),0,1)[...,None]; im=im*(1-mk)+(c(hill)*(1-mixv)+c(h)*mixv)*mk
    im+=np.random.default_rng(1).uniform(-1.2,1.2,im.shape)
    Image.fromarray(np.clip(im,0,255).astype('uint8')).save(f'{OUT}/sky-{name}.webp',quality=84,method=6); print(name,os.path.getsize(f'{OUT}/sky-{name}.webp')//1024,'KB')
