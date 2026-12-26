import sys; from PIL import Image, ImageFilter
import numpy as np, os
# 무늬 세기를 줄이고(적이 묻히지 않게) 평균색을 맞춘다
P={'sand':(.6,(205,186,148),.9),'moss':(.55,(142,146,104),.7),'tide':(.7,(112,158,162),.85),'forge':(.6,(118,92,78),.6),'fsand':(.8,(205,180,137),.85),'fsand0':(.9,(205,180,137),.85),'ftemple':(.6,(180,170,136),.75),'ftide':(.62,(148,168,169),.9),'ssage':(.8,(122,150,136),.9),'scoral':(.62,(203,134,127),.85),'stower':(.75,(214,221,228),.9),'froad':(.72,(140,146,153),.7),'fforge':(.65,(88,82,77),.6)}
P={k:v for k,v in P.items() if os.path.exists(f'out/wall_{k}.png')}
for k,(c,m,sat) in P.items():
    a=np.asarray(Image.open(f'out/wall_{k}.png').convert('RGB')).astype(float); g=a.mean(2,keepdims=True); a=g+(a-g)*sat
    d=(a-a.mean((0,1)))*c; Image.fromarray(np.clip(d+np.array(m),0,255).astype('uint8')).save(f'out/soft_{k}.png')
    Image.open(f'out/soft_{k}.png').resize((512,512),Image.LANCZOS).save(f'out/soft_{k}.webp',quality=80); print(k,os.path.getsize(f'out/soft_{k}.webp')//1024,'KB')
