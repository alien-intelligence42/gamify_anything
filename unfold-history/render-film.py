"""Deterministic, code-drawn historical animation. No model, API, or stock footage.

python3 render-film.py                 # render the complete Hongmen branch graph
python3 render-film.py --clip scene-2  # render one clip
Uses macOS 'say' for optional local Mandarin narration and FFmpeg for MP4 encoding.
"""
from __future__ import annotations

import argparse
import concurrent.futures
import functools
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import wave

import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = Path(__file__).resolve().parent
OUT = ROOT / 'dist/assets/films/hongmen'
W, H, FPS = 1280, 720, 24
INK = '#17231e'
GOLD = '#b6a075'
PAPER = '#e5d6b4'
TAU = math.tau
PALETTE = {'liu':('#647660','#beae87'),'zhang':('#b3a67e','#e0cba0'),
           'xiang':('#874535','#c3a45e'),'fan':('#625c48','#a69b75'),
           'dancer':('#775146','#c3b391'),'bo':('#7a8874','#c0bd91'),
           'guard':('#454e40','#8e967c'),'fankuai':('#554e3c','#b29b64')}
NAMES = {'liu':'刘邦','zhang':'张良','xiang':'项羽','fan':'范增',
         'dancer':'项庄','bo':'项伯','guard':'','fankuai':'樊哙'}
# Explicit choreography: each decision has its own action, blocking, and camera.
CLIPS = {
 'scene-0':('gate','arrive','赴宴之前','晨雾里，刘邦来到鸿门。营门后的楚军，正等着这位先入关中的客人。'),
 'outcome-0-0':('gate','bow','收起锋芒','你让随从退后，向守卫低首致意。长戟缓缓让开，项伯在帐前接应。'),
 'outcome-0-1':('gate','scout','暗记退路','你停下脚步，望向营门旁的小道。张良记住你的眼神，悄悄安排了接应。'),
 'outcome-0-2':('gate','confront','强势入营','你招手让随从上前。楚军立刻横起长戟，营门前的气氛骤然紧张。'),
 'scene-1':('hall','question','席间暗潮','宴帐中，项羽举起酒爵。沛公先入关中，是否另有打算？范增冷冷地看着你。'),
 'outcome-1-0':('hall','explain','坦陈来意','你起身拱手，说明府库封存、等候项王的原委。项羽缓缓点头，放下了酒爵。'),
 'outcome-1-1':('hall','toast','举杯示好','你举杯称颂项羽的战功。两人遥遥相敬，席间暂时响起笑声。'),
 'outcome-1-2':('hall','dispute','重提旧约','你提出先入关中者称王的约定。项羽猛地放下酒爵，范增向帐边递出眼色。'),
 'scene-2':('hall','dance','剑影入席','项庄拔剑起舞，剑锋一次次逼近刘邦。项伯起身遮护，张良悄悄退到帐边。'),
 'outcome-2-0':('hall','rescue','暗中破局','你借项伯的遮护，向张良示意。片刻之后，樊哙持盾入帐，打断了席间的剑舞。'),
 'outcome-2-1':('hall','calm','稳坐席间','你稳住神色，继续与项羽饮酒。项伯随剑而动，始终把寒光挡在身外。'),
 'outcome-2-2':('hall','upend','掀案而起','你骤然起身，推开面前的酒案。项庄收剑后退，帐外的守卫闻声围来。'),
 'scene-3':('trail','pause','去留一念','宴席出现空隙，你来到帐后。张良指向山道。此刻离开，或许比辞行更妥当。'),
 'outcome-3-0':('trail','escape','轻装离营','你脱下厚重的外袍，沿小道快步离开。张良留在原地，目送你消失在夜色中。'),
 'outcome-3-1':('trail','wait','等候回音','你请项伯代为辞行。使者往返奔走，山道上的夜色越来越深。'),
 'outcome-3-2':('trail','return','重回宴帐','你转身回到帐中，准备当面告辞。身后的山道渐远，门口的守卫再次握紧兵器。'),
 'ending-0':('trail','freedom','全身而退','鸿门的灯火渐渐远去。你用克制与信任换来生路。今夜退一步，来日的天下仍未落定。'),
 'ending-1':('trail','pursuit','险过鸿门','你离开了宴帐，身后却传来追问的呼声。前路仍在，但这场酒宴留下的隐患没有散去。'),
 'ending-2':('gate','trapped','困于席间','营门在你眼前合拢。猜忌与仓促的行动，让你错过了离开的时机。此刻，命运落在他人手中。'),
}

def font(size):
    candidates = [os.environ.get('UNFOLD_FONT',''), '/System/Library/Fonts/Supplemental/Songti.ttc',
                  '/usr/share/fonts/opentype/noto/NotoSerifCJK-Regular.ttc']
    for p in candidates:
        if p and Path(p).exists(): return ImageFont.truetype(p,size)
    return ImageFont.load_default()

FONT = font(22)
SMALL_FONT = font(17)
TITLE_FONT = font(32)

def ease(x):
    x=max(0,min(1,x));return x*x*(3-2*x)

def mix(a,b,t):return a+(b-a)*t

def polygon(draw, pts, fill, outline=None, width=1):
    draw.polygon(pts,fill=fill)
    if outline:draw.line(pts+[pts[0]],fill=outline,width=width,joint='curve')

@functools.lru_cache(maxsize=8)
def backdrop(scene):
    """Static art is rasterized once; all actors and physical motion are per frame."""
    top,bottom={'gate':((105,114,93),(194,176,129)),
                'hall':((34,42,31),(92,79,50)),
                'trail':((29,48,49),(91,108,88))}[scene]
    ramp=np.linspace(0,1,H)[:,None,None]
    pixels=np.repeat(np.array(top)[None,None,:]*(1-ramp)+np.array(bottom)[None,None,:]*ramp,W,axis=1)
    noise=np.random.default_rng(207).normal(0,1.7,(H,W,1))
    image=Image.fromarray(np.uint8(np.clip(pixels+noise,0,255)),'RGB').convert('RGBA')
    d=ImageDraw.Draw(image)
    if scene in ('gate','trail'):
        d.ellipse((960,90,1040,170),fill=(218,210,168,160))
        for depth,(base,col) in enumerate([(390,'#6f826d'),(445,'#4b6555'),(500,'#334e3f')]):
            pts=[(0,H),(0,base)]
            for x in range(0,W+80,80):pts.append((x,base-100-70*math.sin(x*.007+depth*1.4)-35*math.cos(x*.016)))
            pts.extend([(W,H)]);polygon(d,pts,col)
        polygon(d,[(0,560),(640,485),(1280,580),(1280,H),(0,H)],'#263c2d')
        polygon(d,[(430,H),(705,493),(780,493),(1190,H)],'#81775b')
        for x in range(0,1280,43):d.line((x,578,x+6,552-(x%17)),fill='#3b5038',width=3)
    if scene=='gate':
        for x in range(0,1280,29):
            polygon(d,[(x,430),(x+10,409),(x+20,430),(x+20,580),(x,580)],'#564e36','#a08d5d',2)
        for x in (400,825):
            d.rectangle((x,240,x+35,590),fill='#3a3025');d.rectangle((x+7,245,x+13,587),fill='#70613f')
        polygon(d,[(350,250),(445,178),(815,178),(910,250)],'#2a3a2a',GOLD,3)
        d.rectangle((400,260,861,283),fill='#615236')
        polygon(d,[(437,280),(630,221),(824,280),(824,574),(437,574)],'#ac9869')
        polygon(d,[(527,573),(630,320),(733,573)],'#1f2c21')
        d.line((630,240,630,320),fill='#dbc292',width=3)
        d.rectangle((420,286,840,295),fill='#cab382')
        for x in (190,1038):
            polygon(d,[(x-95,525),(x,390),(x+100,525)],'#a1936a',GOLD,2)
            polygon(d,[(x-22,525),(x,455),(x+24,525)],'#253629')
    elif scene=='hall':
        polygon(d,[(0,0),(640,25),(1280,0),(1280,530),(0,530)],'#37432c')
        for x in range(-400,1700,140):d.line((640,25,x,530),fill='#646443',width=4)
        for y in (100,190,285,385):d.line((0,y,1280,y),fill='#6e6645',width=3)
        polygon(d,[(0,0),(180,0),(125,260),(55,510),(0,520)],'#613e2b',GOLD,2)
        polygon(d,[(1100,0),(1280,0),(1280,520),(1225,510),(1155,260)],'#613e2b',GOLD,2)
        for x in (145,1120):d.rectangle((x,0,x+17,600),fill='#302c20')
        polygon(d,[(0,535),(1280,535),(1280,H),(0,H)],'#6e5e3f')
        polygon(d,[(480,H),(550,390),(900,390),(1110,H)],'#784d35','#9a7750',4)
        for y in range(408,720,40):d.line((550,y,950+(y-408)//3,y),fill='#9a7750',width=1)
        d.rectangle((720,345,1050,424),fill='#52482d',outline='#9c8554',width=3)
        # Bronze ceremonial screen with an abstract cloud motif.
        d.rectangle((792,143,1064,348),fill='#4c4c2e',outline='#a79358',width=5)
        for y in range(166,340,35):
            for x in range(810,1050,42):d.arc((x,y,x+30,y+20),0,300,fill='#8c7e4d',width=2)
        for x in (300,1190):
            for y in range(90,580,20):d.line((x,y,x+2,y+10),fill='#7c754e',width=1)
    else:
        for x,y,scale in [(100,610,1.15),(1180,620,1.6),(30,580,.9)]:
            d.line((x,y,x+28*scale,y-330*scale),fill='#152c24',width=int(25*scale))
            for j in range(4):
                py=y-(120+j*63)*scale
                polygon(d,[(x-110*scale,py+30),(x+20,py-55*scale),(x+130*scale,py+30)],'#1c392b')
        polygon(d,[(950,455),(1060,325),(1170,455)],'#6f694a',GOLD,2)
        polygon(d,[(1035,455),(1060,370),(1085,455)],'#182c22')
    return image

def flag(im,x,y,t,scale=1):
    d=ImageDraw.Draw(im);d.line((x,y,x,y+230*scale),fill='#302f22',width=4)
    pts=[(x,y),(x+78*scale,y+6*math.sin(t*2)),(x+82*scale,y+90*scale+7*math.sin(t*2+1)),(x,y+83*scale)]
    polygon(d,pts,'#804c37','#b49c68',2)
    d.line((x+38*scale,y+20*scale,x+38*scale,y+60*scale),fill='#c0a773',width=3)
    d.line((x+22*scale,y+42*scale,x+55*scale,y+40*scale),fill='#c0a773',width=3)

def flame(im,x,y,t,scale=1):
    glow=Image.new('RGBA',im.size)
    gd=ImageDraw.Draw(glow)
    for r in range(55,5,-5):gd.ellipse((x-r*scale,y-r*scale,x+r*scale,y+r*scale),fill=(236,169,65,int(2+12*(1-r/55))))
    im.alpha_composite(glow)
    d=ImageDraw.Draw(im)
    d.line((x,y+11*scale,x,y+72*scale),fill='#252b20',width=int(6*scale))
    a=6*math.sin(t*8+x)
    polygon(d,[(x-10*scale,y+14*scale),(x-13*scale,y-4*scale),(x+a*scale,y-40*scale),(x+12*scale,y-2*scale),(x+8*scale,y+15*scale)],'#dca752')
    polygon(d,[(x-5*scale,y+8*scale),(x+a*.5*scale,y-20*scale),(x+5*scale,y+8*scale)],'#f4dc92')

def cup(d,x,y,scale=1):
    polygon(d,[(x-10*scale,y),(x+11*scale,y-2),(x+7*scale,y+12*scale),(x-6*scale,y+12*scale)],'#ac955b','#d1ba7c',2)
    d.line((x-4*scale,y+12*scale,x-6*scale,y+21*scale),fill='#b6a065',width=2)
    d.line((x+5*scale,y+12*scale,x+8*scale,y+20*scale),fill='#b6a065',width=2)

def actor(im,who,x,y,t,scale=1,facing=1,action='idle',phase=0,label=True):
    """Hierarchical puppet: separate legs, torso, head and jointed arms."""
    robe,trim=PALETTE[who]
    layer=Image.new('RGBA',(320,390));d=ImageDraw.Draw(layer)
    cx,feet=160,350
    walking=action in ('walk','run');stride=math.sin(t*(10 if action=='run' else 5)) if walking else 0
    bob=abs(stride)*4 if walking else math.sin(t*1.8)*1.3
    kneel=action=='sit';height=220 if kneel else 285
    neck=feet-height+bob
    sway=stride*4
    # Feet and articulated legs are visible below the flowing robe.
    for side in (-1,1):
        fx=cx+side*17+side*stride*21;fy=feet-max(0,side*stride)*6
        d.line((cx+side*12,feet-72,fx,fy-5),fill='#273027',width=14)
        d.ellipse((fx-10,fy-8,fx+21,fy+2),fill='#14221c')
    pts=[(cx-29,neck+40),(cx+29,neck+40),(cx+40+sway,feet-105),(cx+66+sway+stride*8,feet-8),(cx-62+sway,feet-8),(cx-36,feet-103)]
    polygon(d,pts,robe,trim,2)
    polygon(d,[(cx-22,neck+40),(cx+24,neck+57),(cx+8,neck+136),(cx-5,neck+136)],trim)
    polygon(d,[(cx+17,neck+45),(cx-8,neck+70),(cx-17,neck+138),(cx-24,neck+53)],robe,trim,2)
    d.line((cx,neck+136,cx-12,feet-16),fill=trim,width=2)
    d.rectangle((cx-37,neck+135,cx+38,neck+145),fill='#3d3928')
    d.rectangle((cx-2,neck+134,cx+12,neck+147),fill=trim)
    for side in (-1,1):d.line((cx+side*22,neck+165,cx+side*40+sway,feet-15),fill=trim,width=1)
    # Arm paths change per action, rather than moving a static portrait.
    arm=-.6 if who=='guard' else 0
    if action in ('toast','explain'):arm=-1.15*ease(phase*3)
    if action=='signal':arm=-1.7*ease(phase*3)
    if action=='sword':arm=-1+1.2*math.sin(t*2.8)
    if action=='block':arm=-.8+.25*math.sin(t*2)
    if action=='bow':arm=-.6
    if action=='angry':arm=-1.7*max(0,math.sin(phase*math.pi))
    if walking:arm=.38*stride
    shoulder=(cx+24,neck+58);elbow=(cx+49+20*math.sin(arm),neck+105+22*math.sin(arm));hand=(cx+62+32*math.cos(arm),neck+122+72*math.sin(arm))
    d.line([shoulder,elbow,hand],fill=trim,width=24)
    d.line([shoulder,elbow,hand],fill=robe,width=20)
    d.ellipse((hand[0]-7,hand[1]-7,hand[0]+7,hand[1]+7),fill='#c4ac7b')
    if action=='bow':
        d.line([(cx-24,neck+58),(cx-44,neck+102),(cx+14,neck+109)],fill=trim,width=25)
        d.line([(cx-24,neck+58),(cx-44,neck+102),(cx+14,neck+109)],fill=robe,width=20)
    else:
        d.line([(cx-25,neck+58),(cx-44,neck+110),(cx-32-stride*17,neck+148)],fill=trim,width=24)
        d.line([(cx-25,neck+58),(cx-44,neck+110),(cx-32-stride*17,neck+148)],fill=robe,width=20)
    # Face in profile, cap, hair, and beard.
    lean=12*math.sin(phase*math.pi) if action=='bow' else 0
    hx=cx+lean;hy=neck
    d.rectangle((hx-7,hy+16,hx+10,hy+47),fill='#b89e6c')
    d.ellipse((hx-22,hy-21,hx+23,hy+30),fill='#c8b086',outline='#645e40',width=2)
    polygon(d,[(hx+18,hy-3),(hx+29,hy+8),(hx+19,hy+12)],'#c8b086')
    polygon(d,[(hx-22,hy-9),(hx-18,hy-24),(hx+12,hy-27),(hx+24,hy-10)],'#1a2720')
    d.rectangle((hx-18,hy-30,hx+17,hy-18),fill='#1d2b22',outline=trim,width=2)
    d.rectangle((hx-8,hy-43,hx+9,hy-29),fill='#1b2921',outline=trim,width=1)
    blink=(t*1.1+who.__len__())%4>.14
    d.line((hx+10,hy+1,hx+17,hy+(1 if blink else 3)),fill='#243025',width=2)
    d.line((hx+10,hy-4,hx+18,hy-3),fill='#4b4932',width=2)
    if who not in ('dancer','zhang'):polygon(d,[(hx-8,hy+20),(hx+19,hy+19),(hx+12,hy+52),(hx-1,hy+43)],'#273227')
    else:d.line((hx+9,hy+19,hx+18,hy+18),fill='#65583e',width=2)
    if who=='guard':
        d.line((cx+90,20,cx+90,350),fill='#aca681',width=4)
        polygon(d,[(cx+90,1),(cx+80,29),(cx+100,29)],'#b7c0ac')
        d.line((cx+90,30,cx+113,43,cx+109,65),fill='#b7c0ac',width=4)
    if who=='fankuai':d.ellipse((cx+43,neck+75,cx+120,neck+178),fill='#4d5139',outline=GOLD,width=5)
    if action in ('sword','block'):
        a=arm-1.4;tip=(hand[0]+125*math.cos(a),hand[1]+125*math.sin(a))
        d.line((hand,tip),fill='#e1e1c7',width=5)
        d.line((hand[0]-12,hand[1]-4,hand[0]+12,hand[1]+4),fill='#c3a45e',width=4)
    if action=='toast':cup(d,hand[0]+4,hand[1]-14,.9)
    if facing<0:layer=layer.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    if scale!=1:layer=layer.resize((int(320*scale),int(390*scale)),Image.Resampling.BICUBIC)
    im.alpha_composite(layer,(int(x-160*scale),int(y-350*scale)))
    if label and NAMES[who]:
        draw=ImageDraw.Draw(im);name=NAMES[who];box=draw.textbbox((0,0),name,font=SMALL_FONT);tw=box[2]-box[0]
        label_y=min(y+12,620)
        draw.rounded_rectangle((x-tw/2-9,label_y,x+tw/2+9,label_y+28),radius=3,fill=(16,29,22,160))
        draw.text((x-tw/2,label_y+1),name,font=SMALL_FONT,fill='#d7c9a4')

def table(im,x,y,width=180,tilt=0):
    layer=Image.new('RGBA',(width+50,110));d=ImageDraw.Draw(layer)
    polygon(d,[(10,30),(width,30),(width+15,52),(0,52)],'#876e40','#b39861',2)
    for dx in (15,width-10):d.rectangle((dx,50,dx+9,92),fill='#423e27')
    d.ellipse((width//2-24,15,width//2+24,32),fill='#a79968',outline='#d5c18a',width=2)
    cup(d,35,9,.8);cup(d,width-30,8,.8)
    if tilt:layer=layer.rotate(tilt,Image.Resampling.BICUBIC,expand=True)
    im.alpha_composite(layer,(int(x),int(y)))

def draw_frame(scene,action,title,t,duration):
    im=backdrop(scene).copy();d=ImageDraw.Draw(im);p=t/duration;move=ease(p)
    if scene=='gate':
        flag(im,355,145,t);flag(im,925,170,t+1,.85)
        for x in (366,883):flame(im,x,450,t,.65)
        if action=='trapped':
            polygon(d,[(437,282),(437+190*move,282),(437+190*move,576),(437,576)],'#63563b',GOLD,2)
            polygon(d,[(824-190*move,282),(824,282),(824,576),(824-190*move,576)],'#63563b',GOLD,2)
        actor(im,'guard',850,570,t,.8,-1,'angry' if action=='confront' else 'idle',p,label=False)
        actor(im,'guard',425,570,t,.8,1,'idle',p,label=False)
        lx=325+210*move if action=='arrive' else 520
        if action=='confront':lx=500+70*move
        actor(im,'zhang',lx-120,625,t,.85,1,'walk' if action=='arrive' else 'signal' if action=='scout' else 'idle',p)
        actor(im,'liu',lx,645,t,1,1,'walk' if action=='arrive' else 'bow' if action=='bow' else 'signal' if action=='scout' else 'angry' if action=='confront' else 'idle',p)
        if action=='confront':actor(im,'guard',200+210*move,655,t,.9,1,'walk',p,label=False)
        if action=='trapped':
            actor(im,'guard',150+280*move,650,t,1,1,'walk',p,label=False)
            actor(im,'guard',1110-360*move,650,t,1,-1,'walk',p,label=False)
    elif scene=='hall':
        for x in (200,1090):flame(im,x,345,t,.85)
        xiang_action='toast' if action in ('question','toast') else 'angry' if action in ('dispute','upend') else 'sit'
        actor(im,'fan',1085,445,t,.65,-1,'signal' if action=='dispute' else 'sit',p)
        actor(im,'xiang',865,500,t,.91,-1,xiang_action,p)
        table(im,760,452,230)
        liu_action={'explain':'bow','toast':'toast','dispute':'explain','calm':'toast','upend':'angry'}.get(action,'sit')
        actor(im,'liu',350,605,t,.97,1,liu_action,p)
        zhx=185-150*ease((p-.2)*2) if action in ('dance','rescue') else 185
        actor(im,'zhang',zhx,550,t,.74,1,'walk' if action in ('dance','rescue') else 'sit',p)
        table(im,280+50*move if action=='upend' else 280,565+20*move,210,tilt=-25*math.sin(p*math.pi) if action=='upend' else 0)
        if action in ('dance','rescue','calm','upend'):
            dx=650+70*math.sin(t*.9)
            if action=='rescue':dx+=130*ease((p-.4)*2)
            actor(im,'dancer',dx,635,t,1.02,-1,'sword' if action!='upend' else 'walk',p)
            actor(im,'bo',505+22*math.sin(t*.9),625,t,.93,1,'block',p)
        if action=='rescue' and p>.28:actor(im,'fankuai',-100+350*ease((p-.28)*2),680,t,1.12,1,'run' if p<.8 else 'angry',p)
        if action=='upend':
            actor(im,'guard',1130-150*move,645,t,.9,-1,'walk',p,label=False)
            actor(im,'guard',1200-125*move,575,t,.8,-1,'walk',p,label=False)
    else:
        flame(im,1060,431,t,.36)
        moving=action in ('escape','freedom','pursuit','return')
        if action=='return':lx=mix(610,1060,move);facing=1
        elif moving:lx=mix(870,270,move);facing=-1
        else:lx=655;facing=-1
        if action=='freedom':
            actor(im,'zhang',lx+115,603,t,.8,-1,'walk',p)
            actor(im,'fankuai',lx-110,632,t,.95,-1,'walk',p)
        else:actor(im,'zhang',820,580,t,.8,-1,'signal' if action in ('pause','escape') else 'idle',p)
        actor(im,'liu',lx,640-65*move if action=='return' else 640,t,1, facing,'run' if action in ('escape','pursuit') else 'walk' if moving else 'idle',p)
        if action=='wait':actor(im,'bo',mix(1030,720,.5-.5*math.cos(p*TAU)),590,t,.78,-1 if p<.5 else 1,'run',p)
        if action=='pursuit':
            actor(im,'guard',1150-300*move,580,t,.65,-1,'run',p,label=False)
            flame(im,1120-300*move,400,t,.7)
    # Drifting dust/fireflies and smoke; distinct from the static painted backdrops.
    d=ImageDraw.Draw(im)
    for i in range(18):
        x=(i*97+t*(8+i%3))%W;y=140+(i*73)%430+8*math.sin(t+i)
        a=int(25+30*(.5+.5*math.sin(t+i)))
        d.ellipse((x,y,x+2,y+2),fill=(218,200,142,a))
    # A real camera dolly on top of articulated character motion.
    zoom=1.025+.035*ease(p)
    if action in ('dance','dispute','upend'):zoom+=.025*math.sin(p*math.pi)
    cw,ch=int(W/zoom),int(H/zoom);cx=W//2+int(18*math.sin(p*math.pi));cy=H//2
    im=im.crop((cx-cw//2,cy-ch//2,cx+cw//2,cy+ch//2)).resize((W,H),Image.Resampling.BICUBIC)
    # Deliberate cinematic frame; leave the lower region for toggleable subtitles.
    d=ImageDraw.Draw(im);d.rectangle((0,0,W,55),fill='#0e1812');d.rectangle((0,665,W,H),fill='#0e1812')
    d.text((42,78),title,font=TITLE_FONT,fill='#d5c5a0')
    d.line((44,126,110,126),fill='#ad8f56',width=2)
    d.text((W-215,82),'程 序 动 画 · 鸿 门 宴',font=SMALL_FONT,fill='#c1b28a')
    fade=min(1,t/.4)
    if fade<1:im=Image.blend(Image.new('RGBA',im.size,'#0e1812'),im,max(0,fade))
    return im.convert('RGB')

def ffmpeg_path():
    if os.environ.get('FFMPEG_BIN'):return os.environ['FFMPEG_BIN']
    if shutil.which('ffmpeg'):return shutil.which('ffmpeg')
    import imageio_ffmpeg
    return imageio_ffmpeg.get_ffmpeg_exe()

def synthesize(ffmpeg,tmp,clip_id,narration,voice):
    speech=tmp/(clip_id+'.aiff')
    if voice and shutil.which('say'):
        subprocess.run(['say','-v',voice,'-r','205','-o',str(speech),narration],check=True,capture_output=True)
        decoded=tmp/(clip_id+'-voice.wav')
        subprocess.run([ffmpeg,'-v','error','-y','-i',str(speech),'-ar','24000','-ac','1',str(decoded)],check=True)
        with wave.open(str(decoded),'rb') as f: samples=np.frombuffer(f.readframes(f.getnframes()),dtype='<i2').astype(np.float32)/32768
        duration=max(7,len(samples)/24000+1.0)
    else:
        duration=max(7,min(14,len(narration)/4));samples=np.zeros(int(duration*24000),np.float32)
    count=int(duration*24000);time=np.arange(count)/24000
    rng=np.random.default_rng(clip_id.encode()[0]+len(clip_id))
    # Original synthesized ambience: wind, a low musical drone, and bell harmonics.
    sound=rng.normal(0,.002,count)+.007*np.sin(TAU*98*time)+.004*np.sin(TAU*147*time)
    for start in (0,duration*.58):
        dt=np.maximum(0,time-start);env=np.exp(-dt*1.2)*(time>=start)
        sound+=.015*env*(np.sin(TAU*392*dt)+.4*np.sin(TAU*587*dt))
    delay=int(.4*24000);end=min(count,delay+len(samples));sound[delay:end]+=samples[:end-delay]*.9
    sound*=np.minimum(1,time/.1)*np.minimum(1,(duration-time)/.3)
    audio=tmp/(clip_id+'.wav')
    with wave.open(str(audio),'wb') as f:f.setnchannels(1);f.setsampwidth(2);f.setframerate(24000);f.writeframes(np.int16(np.clip(sound,-.98,.98)*32767).tobytes())
    sentences=[x.strip()+'。' for x in narration.split('。') if x.strip()];chars=sum(len(x) for x in sentences)
    end_voice=min(duration-.3,.4+len(samples)/24000);cursor=.4;captions=[]
    for text in sentences:
        end=cursor+(end_voice-.4)*len(text)/chars;captions.append({'start':round(cursor,2),'end':round(end,2),'text':text});cursor=end
    return duration,audio,captions

def render_clip(clip_id,ffmpeg,tmp,voice):
    scene,action,title,narration=CLIPS[clip_id]
    duration,audio,captions=synthesize(ffmpeg,tmp,clip_id,narration,voice)
    target=OUT/(clip_id+'.mp4');partial=OUT/(clip_id+'.partial.mp4')
    args=[ffmpeg,'-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','pipe:0','-i',str(audio),'-c:v','libx264','-preset','veryfast','-crf','24','-pix_fmt','yuv420p','-c:a','aac','-b:a','80k','-movflags','+faststart','-shortest',str(partial)]
    process=subprocess.Popen(args,stdin=subprocess.PIPE,stderr=subprocess.PIPE)
    try:
        frames=math.ceil(duration*FPS)
        for frame in range(frames):process.stdin.write(draw_frame(scene,action,title,frame/FPS,duration).tobytes())
        process.stdin.close();error=process.stderr.read().decode();code=process.wait()
        if code:raise RuntimeError(error)
        partial.replace(target)
    except BaseException:
        process.kill();process.wait();partial.unlink(missing_ok=True);raise
    result={'url':f'./assets/films/hongmen/{clip_id}.mp4','duration':round(duration,2),'source':'procedural-animation','captions':captions,'choreography':action,'narration':bool(voice)}
    (OUT/(clip_id+'.json')).write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    print(f'Rendered {clip_id}: {duration:.1f}s, {target.stat().st_size//1024} KB',flush=True)
    return result

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--clip',choices=CLIPS);parser.add_argument('--voice',default='Tingting' if shutil.which('say') else '');parser.add_argument('--workers',type=int,default=2);parser.add_argument('--manifest-only',action='store_true');args=parser.parse_args()
    OUT.mkdir(parents=True,exist_ok=True)
    if not args.manifest_only:
        ffmpeg=ffmpeg_path()
        with tempfile.TemporaryDirectory(prefix='unfold-render-') as td:
            with concurrent.futures.ThreadPoolExecutor(max_workers=max(1,min(args.workers,4))) as pool:
                jobs=[pool.submit(render_clip,key,ffmpeg,Path(td),args.voice) for key in ([args.clip] if args.clip else CLIPS)]
                for job in concurrent.futures.as_completed(jobs):job.result()
    media={}
    for key in CLIPS:
        meta=OUT/(key+'.json')
        if meta.exists() and (OUT/(key+'.mp4')).exists():media['hongmen/'+key]=json.loads(meta.read_text())
    draw_frame('hall','dance','剑影入席',3,12).save(OUT/'poster.jpg',quality=88)
    (ROOT/'dist/film-media.js').write_text('// Generated by render-film.py. Each entry is an actual, code-rendered MP4.\nexport const BUNDLED_FILMS = '+json.dumps(media,ensure_ascii=False,indent=2)+';\nexport const BUNDLED_POSTERS = {"hongmen":"./assets/films/hongmen/poster.jpg"};\n')
    print(f'Ready: {len(media)} / 19 clips. Run npm run build:film to embed them in the standalone HTML.',flush=True)

if __name__=='__main__':main()
