"""Mix the real game sounds onto a rendered scene: python3 eng/mix.py in.mp4 out.mp4 (needs in.mp4.json)"""
import json,os,sys,subprocess,random
SND=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'snd','')
import numpy as np
SR=48000;V={'step':(['step_grass%d'%i for i in range(1,7)],1.5),'land':(['step_grass2','step_grass5'],2.2),'fuse':(['random_fuse'],.6),
'crit':(['entity_player_attack_crit1','entity_player_attack_crit2'],.35),'chit':(['mob_creeper_say1','mob_creeper_say2'],.4),'cdie':(['mob_creeper_death'],.45),
'pop':(['random_pop'],.35),'orb':(['random_orb'],.18),'poof':([],0),'place':(['dig_wood%d'%i for i in range(1,5)],.8),
'hitstone':(['step_stone1','step_stone2'],.8),'stepstone':(['step_stone%d'%i for i in range(1,7)],1.2),'zsay':(['mob_zombie_say1','mob_zombie_say2','mob_zombie_say3'],.5),'zhurt':(['mob_zombie_hurt1','mob_zombie_hurt2'],.6),'zdie':(['mob_zombie_death'],.6),
'gthrow':(['mob_irongolem_throw'],.7),'villager':(['mob_villager_no1','mob_villager_no2','mob_villager_no3'],.6),'spider':(['mob_spider_say1','mob_spider_say2'],.6),'stare':(['mob_endermen_stare'],.45),'skel':(['mob_skeleton_say1','mob_skeleton_say2'],.5),
'cow':(['mob_cow_say1','mob_cow_say3'],.4),'pig':(['mob_pig_say1','mob_pig_say2'],.4),'sheep':(['mob_sheep_say1','mob_sheep_say2'],.4),'chicken':(['mob_chicken_say1','mob_chicken_say2'],.4),
'cave':(['ambient_cave_cave1'],.35),'lava':(['liquid_lava'],.5),'water':(['liquid_water'],.6),'bucket':(['item_bucket_empty1','item_bucket_empty2'],.7),'fizz':(['random_fizz'],.12),
'breakstone':(['dig_stone1','dig_stone2','dig_stone3'],.8)}
inp,out=sys.argv[1:3];d=json.load(open(inp+'.json'));random.seed(4);mix=np.zeros((int(SR*(d['total']+1)),2),np.float32);cache={}
def load(n):
    if n not in cache: cache[n]=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',SND+n+'.ogg','-f','f32le','-ac','2','-ar',str(SR),'-'],capture_output=True,check=True).stdout,np.float32).reshape(-1,2)
    return cache[n]
kill=min([e['at'] for e in d['events'] if e.get('n')=='cdie'],default=1e9)
for e in d['events']:
    if e.get('at') is None or not 0<=e['at']<d['total']: continue
    f,g=(e['s'],e.get('g',.5)) if 's' in e else V[e['n']]   # a scene may name its own sounds: { t, s: ['mob_villager_yes1'], g: .5 }
    if not f: continue
    a=load(random.choice(f)); r=random.uniform(.93,1.07)*(random.uniform(.8,1.3) if e.get('n')=='orb' else 1)*e.get('p',1)   # p: pitch, 1.5 for babies
    x=np.arange(0,len(a)-1,r); a=np.stack([np.interp(x,np.arange(len(a)),a[:,c]) for c in (0,1)],1)*g
    i=int(e['at']*SR)
    if e.get('n')=='fuse' and e['at']<kill: a=a[:int((kill-e['at'])*SR)]   # hiss stops when the creeper dies
    a=a[:len(mix)-i]; mix[i:i+len(a)]+=a
mix=mix[:int(SR*d['total'])]; pk=abs(mix).max(); mix=np.tanh(mix*(1.1/max(pk,1e-6)))*.9
# music: [{ f: 'sweden', at, len, from, g, in, out }], files in music/ next to the kit. Every song is brought to the same loudness first, then g.
MUS=os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),'music','')
for m in d.get('music',[]):
    a=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-ss',str(m.get('from',0)),'-t',str(m['len']),'-i',MUS+m['f']+'.mp3','-f','f32le','-ac','2','-ar',str(SR),'-'],capture_output=True,check=True).stdout,np.float32).reshape(-1,2).copy()
    a*=m.get('g',1)*.08/max(np.sqrt((a**2).mean()),1e-5); n=len(a); x=np.arange(n)/SR; a*=np.minimum(1,np.minimum(x/m.get('in',1.5),(n/SR-x)/m.get('out',2)))[:,None]
    i=int(m['at']*SR); a=a[:max(0,len(mix)-i)]; mix[i:i+len(a)]+=a
if d.get('music'): mix=np.tanh(mix*.95)
subprocess.run(['ffmpeg','-v','error','-y','-i',inp,'-f','f32le','-ac','2','-ar',str(SR),'-i','-','-c:v','copy','-c:a','aac','-b:a','192k','-movflags','+faststart',out],input=mix.astype(np.float32).tobytes(),check=True)
