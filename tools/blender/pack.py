"""블렌더에서 뽑은 glb 소품들을 게임용 파일 하나로 줄여 묶는다: python pack.py <glb 폴더> <출력 .bin>
[머리말 길이 u32][머리말 JSON(4바이트 맞춤)] 뒤에 모델마다 위치 u16×3, 법선 i8×3, 색(제곱근) u8×3, 삼각형 번호 u16 (칸마다 4바이트 맞춤)"""
import json,struct,sys,numpy as np
SRC,OUT=sys.argv[1:3]; NAMES=['crate','crate_long','crate_cloth','pot','pot_small','brazier','palm','idol']
T={5120:'i1',5121:'u1',5122:'<i2',5123:'<u2',5125:'<u4',5126:'<f4'}; K={'SCALAR':1,'VEC3':3,'VEC4':4}
head={}; body=b''
def put(a):
    global body
    at=len(body); b=a.tobytes(); body+=b+b'\0'*(-len(b)%4); return at
for n in NAMES:
    d=open(f'{SRC}/{n}.glb','rb').read(); L=struct.unpack('<I',d[12:16])[0]; j=json.loads(d[20:20+L]); B=d[28+L:]
    def acc(i):
        a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]; o=v.get('byteOffset',0)+a.get('byteOffset',0); k=K[a['type']]
        assert 'byteStride' not in v
        return np.frombuffer(B,T[a['componentType']],a['count']*k,o).reshape(-1,k)
    for nd in j['nodes']: assert not ({'rotation','scale','matrix','translation'}&nd.keys()),(n,nd)
    for m in j['meshes']:
        p=m['primitives'][0]; at=p['attributes']; P=acc(at['POSITION']).astype(float); N=acc(at['NORMAL']); C=acc(at['COLOR_0'])[:,:3]/65535; I=acc(p['indices']).ravel()
        key=np.concatenate([np.round(P/2e-4),np.round(N*60),np.round(np.sqrt(C)*255)],1).astype(int)
        _,f,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); I=inv.ravel()[I].reshape(-1,3); I=I[(I[:,0]!=I[:,1])&(I[:,1]!=I[:,2])&(I[:,0]!=I[:,2])]
        P,N,C=P[f],N[f],C[f]; lo,hi=P.min(0),P.max(0); assert len(P)<65536
        name=n+('_glow' if 'glow' in m['name'] else '')
        head[name]=dict(v=len(P),i=I.size,min=lo.round(4).tolist(),max=hi.round(4).tolist(),
            pos=put(np.round((P-lo)/(hi-lo)*65535).astype('<u2')),nor=put(np.round(N*127).astype('i1')),col=put(np.round(np.sqrt(C)*255).astype('u1')),idx=put(I.astype('<u2')))
        print(name,len(P),'점',I.size//3,'삼각형',head[name]['min'],head[name]['max'])
h=json.dumps(head,separators=(',',':')).encode(); h+=b' '*(-len(h)%4); open(OUT,'wb').write(struct.pack('<I',len(h))+h+body); print(len(h)+len(body)+4)
