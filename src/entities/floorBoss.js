import { Miniboss, MINIBOSS_TYPES } from './miniboss.js';
import { arenaArtIndex } from '../world/floorBossRooms.js';
import { Enemy } from './enemy.js';
import { gameSettings } from '../config/gameSettings.js';
import { safePlacement } from '../config/debugSettings.js';
import { drawArt } from '../rendering/spriteArt.js';
import { shakeScreenAt } from '../rendering/camera.js';
import { BossShot, BossBomb, bossEffect, BOSS_EFFECTS, BOSS_BLAST, BOSS_FIRE } from '../combat/bossAttacks.js';

const names=['Bone Warden','Goblin Siege Chief','Slime Hydra','Eclipse Bat'];

// Testing shortcuts explicitly select an arena, regardless of the run's order.
export function bossTestingRows(startFight) {
    return Array.from({length:8}, (_, index) => ({
        label: names[index % 4] + (index >= 4 ? ' (alternate)' : ''),
        confirm: true,
        action: () => startFight(index + 1)
    }));
}
const directions=['south','southwest','west','northwest','north','northeast','east','southeast'];
const stats=[{hp:28,damage:3,speed:.75,shotSpeed:2.8,cap:24},
    {hp:40,damage:4,speed:1.1,shotSpeed:3.3,cap:20},
    {hp:55,damage:3,speed:.85,shotSpeed:2.1,cap:30},
    {hp:65,damage:4,speed:1.5,shotSpeed:3,cap:24}];
export const BOSS_ART_PATHS=[BOSS_EFFECTS,BOSS_BLAST,BOSS_FIRE,...MINIBOSS_TYPES.flatMap(type=>[`bosses/${type}-move.png`,`bosses/${type}-poses.png`])];
export const PATTERN_NAMES=[['Rotating Bone Ring','Crossfire','Bone Volley','Double Orbit','Crypt Sweep'],
    ['Minefield','Shrapnel Fan','Bomb Lob','Siege Barrage','Rolling Demolition'],
    ['Ricochet Fans','Split Tide','Seeking Glob','Twin Tide','Hydra Convergence'],
    ['Dash Corridors','Wing Spiral','Echo Fans','Eclipse Cross','Counter-Spirals']];
for(let i=0;i<4;i++) {
    const typePrefix='Minibosses.'+MINIBOSS_TYPES[i]+'.';
    for (const [key,definition] of gameSettings.definitions) {
        if (!key.startsWith(typePrefix)) continue;
        const rest=key.slice(typePrefix.length);
        if (!['health','damage','size','brightness','speed','xp','gold'].includes(rest) && !rest.startsWith('movement.')) {
            definition.hidden=true; // Legacy boss spells/attacks are retained for old save compatibility.
        }
    }
    const prefix=typePrefix+'Patterns.';
    const define=(key,label,value,min,max,step)=>gameSettings.define(prefix+key,label,value,min,max,step);
    define('phase','Enrage health fraction',1/3,.05,1,.01);
    define('moveTime','Movement interval (frames)',75,20,240,5);
    define('warning','Warning duration (frames)',i===3?48:42,20,150,2);
    define('recovery','Recovery (frames)',45,15,150,5);
    define('attackRate','Attack interval multiplier',1,.5,2,.1);
    define('projectileSpeed','Projectile speed',stats[i].shotSpeed,.5,8,.1);
    define('projectileSize','Projectile size',16,8,32,1);
    define('projectileRadius','Projectile hit radius',3,1,25,1);
    define('projectileDamage','Projectile damage multiplier',i===1||i===3?.5:1,0,3,.1);
    define('brightness','Projectile brightness',1,0,1.5,.05);
    define('cap','Active projectile cap',stats[i].cap,5,40,1);
    define('count','Fan / wave count multiplier',1,.5,1.5,.1);
    define('spread','Spread multiplier',1,.75,1.5,.05);
    define('wavePause','Wave pause (frames)',30,15,90,1);
    if(i===1) {
        define('bombCap','Active bombs / fire cap',4,1,4,1);
        define('fuse','Bomb fuse (frames)',78,45,180,1);
        define('stagger','Bomb stagger (frames)',18,6,60,1);
        define('radius','Blast radius',50,25,75,1);
        define('bombSize','Bomb sprite size',20,12,32,1);
        define('bombBrightness','Bomb brightness',1,0,1.5,.05);
        define('fireRadius','Fire radius',45,20,70,1);
        define('fireDuration','Fire duration (frames)',120,0,240,5);
        define('fireDamage','Fire damage multiplier',.5,0,2,.1);
        define('fireTick','Fire tick (frames)',30,15,90,1);
    }
    if(i===2) {
        define('bounces','Maximum bounces',2,0,4,1);
        define('life','Glob life (frames)',180,60,7200,5);
        define('homing','Seeking turn (degrees/frame)',1,0,3,.1);
    }
    if(i===3) {
        define('dashSpeed','Dash speed',9,3,12,.5);
        define('dashDistance','Dash distance',330,75,400,5);
        define('dashPause','Dash pause (frames)',24,12,90,1);
    }
    for(let p=0;p<5;p++) define('attack'+p,PATTERN_NAMES[i][p]+' weight',1,0,3,.25);
}
const TAU=Math.PI*2;
const overlap=(a,b)=>a.x<b.x+b.size&&a.x+a.size>b.x&&a.y<b.y+b.size&&a.y+a.size>b.y;
const center=e=>[e.x+e.size/2,e.y+e.size/2];

export class FloorBoss extends Miniboss {
    constructor(x,y,sprites,tier=1,random=Math.random,balance=null,type) {
        super(x,y,sprites,tier,random,balance,type);
        this.artRow=MINIBOSS_TYPES.indexOf(this.type);
        const s=stats[this.artRow], cycle=Math.floor((this.tier-1)/4);
        this.name=names[this.artRow];
        this.baseHealth=this.maxHealth=this.health=s.hp+cycle*24;
        this.baseDamage=this.damage=s.damage+cycle;
        this.baseSpeed=this.speed=s.speed*Math.min(1.5,1+cycle*.08);
        this.state='MOVE';this.timer=75;this.lastAttack=-1;this.attack=-1;
        this.phaseTwo=false;this.summoned=0;this.wave=0;this.warning=[];
    }
    pattern(key,fallback) {return this.setting('Patterns.'+key,fallback);}
    get glowColor() {return this.enraged?[1,.3,.2]:[[.45,.8,1],[1,.45,.15],[.35,1,.25],[.75,.4,1]][this.artRow];}
    get enraged() {return this.phaseTwo || this.health/this.maxHealth<=this.pattern('phase',1/3)+1e-5;} // settings round to 5 decimals
    availableAttacks() {return Array.from({length:this.enraged?5:3},(_,i)=>i);}
    selectAttack() {
        const choices=this.availableAttacks().filter(i=>i!==this.lastAttack);
        const weighted=choices.map(i=>[i,this.pattern('attack'+i,1)]);
        let total=weighted.reduce((sum,item)=>sum+item[1],0);
        if(total<=0)return choices[Math.floor(this.random()*choices.length)];
        let pick=this.random()*total;
        for(const [i,weight] of weighted){pick-=weight;if(pick<0)return i;}
        return weighted[weighted.length-1][0];
    }
    // Match existing ordinary enemy settings, but never modify their definitions.
    summon(player,world,walls,tileSize,enemies,spritesByType) {
        const room=world.rooms[this.roomId];if(!room)return;
        while(this.summoned<2) {
            const angle=this.summoned*Math.PI+Math.PI/4;
            const origin={x:this.x+Math.cos(angle)*90,y:this.y+Math.sin(angle)*90};
            const mob=new Enemy(0,0,spritesByType[this.type]||{}, {type:this.type,health:2,speed:1,random:this.random,balance:this.balance});
            mob.roomId=this.roomId;mob.summonedBy=this;mob.xpAmount=10;
            const size=mob.setting('size',mob.size);
            const place=safePlacement(world,walls,tileSize,room,size,[player,...enemies.filter(e=>e.isAlive())],origin);
            if(!place)return; // Retry on later updates if a developer setting fills the room.
            mob.x=place.x;mob.y=place.y;mob.size=size;mob.hitbox={x:0,y:0,w:size,h:size};
            mob.syncBalance(world,tileSize,walls,enemies,player);
            enemies.push(mob);this.summoned++;
        }
    }
    fan(angle,count,spread,x,y,options={}) {
        count=Math.max(1,Math.round(count*this.pattern('count',1)));
        spread*=this.pattern('spread',1);
        return Array.from({length:count},(_,i)=>({angle:angle+(i-(count-1)/2)*spread,x,y,...options}));
    }
    ring(angle,count,gaps,x,y) {
        return Array.from({length:count},(_,i)=>i).filter(i=>!gaps.includes(i)).map(i=>({angle:angle+TAU*i/count,x,y}));
    }
    // Each entry is one independently telegraphed wave. Aim is locked here.
    planWave(player,world,walls,tileSize,enemies,projectiles=[],activeBombs=[]) {
        const [x,y]=center(this),[px,py]=center(player),a=Math.atan2(py-y,px-x), w=this.wave,p=this.attack;
        let shots=[],bombs=[],dash=null,waves=1;
        const fan=(angle,count,spread,ox=x,oy=y,opts={})=>this.fan(angle,count,spread,ox,oy,opts);
        if(this.artRow===0) {
            if(p===0) shots=this.ring(a+this.castSerial*.43,12,[0,1],x,y);
            if(p===1) for(let i=0;i<4;i++)shots.push(...fan(i*Math.PI/2+(this.castSerial%2)*Math.PI/4,3,Math.PI/12));
            if(p===2){waves=2;shots=fan(a,5,Math.PI/12);}
            if(p===3){waves=2;shots=this.ring(a+w*Math.PI/16,16,[0,1,8,9],x,y);}
            if(p===4){waves=2;const side=a+(w?1:-1)*Math.PI/2;for(let i=-1;i<=1;i++)shots.push(...fan(a,3,.10,x+Math.cos(side)*18+i*Math.cos(a+Math.PI/2)*15,y+Math.sin(side)*18+i*Math.sin(a+Math.PI/2)*15));}
        } else if(this.artRow===1) {
            if(p===0||p===3){waves=p===3?2:1;for(let i=0;i<4;i++){const angle=a+(i-1.5)*Math.PI*7/18+w*.6; if(i===3&&p===3)continue; bombs.push({x:px+Math.cos(angle)*90,y:py+Math.sin(angle)*90,fuse:this.pattern('fuse',78)+i*this.pattern('stagger',18)});}}
            if(p===1){waves=2;shots=fan(a,5,Math.PI/10);}
            if(p===2){waves=2;bombs.push({x:px+(player.vx||0)*12,y:py+(player.vy||0)*12,flight:24});}
            if(p===4){
                waves=4;
                if(w===0) this.rollingLane={x,y,angle:a};
                if(w<3){
                    const lane=this.rollingLane;
                    bombs.push({x:lane.x+Math.cos(lane.angle)*(60+w*50),y:lane.y+Math.sin(lane.angle)*(60+w*50),flight:18,rolling:true});
                }else shots=fan(a,5,.23);
            }
        } else if(this.artRow===2) {
            const bounce={bounces:this.pattern('bounces',2)};
            if(p===0)shots=[...fan(a-.45,4,Math.PI/9,x,y,bounce),...fan(a+.45,4,Math.PI/9,x,y,bounce)];
            if(p===1||p===3){waves=3;shots=fan(a+(w-1)*.5,p===3?10:8,Math.PI/(p===3?10:8),x+(p===3?(w%2?12:-12):0),y,bounce);}
            if(p===2)shots=[...fan(a,4,.35),...fan(a,1,0,x,y,{homing:true})];
            if(p===4){waves=3;shots=fan(a,5,.27,x+(w-1)*16,y-8,bounce);if(w===2)shots.push(...fan(a,1,0,x,y,{homing:true}));}
        } else {
            if(p===0||p===3){waves=p===0?2:3;let angle=a;if(p===3){
                    const base=Math.round(a/(Math.PI/2))*Math.PI/2;
                    angle=base+(w===0?0:w===1?Math.PI/4:-Math.PI/4);
                }
                // Lock the exact collision-limited lane, including the boss body.
                const limit=this.pattern('dashDistance',330);let length=0;
                for(let d=2;d<=limit;d+=2){if(!this.canMoveTo(this.x+Math.cos(angle)*d,this.y+Math.sin(angle)*d,world,tileSize,walls,enemies))break;length=d;}
                dash={x,y,angle,length,remaining:length,hit:false};
            }
            if(p===1||p===4){waves=4;shots=this.ring(a+(p===4?(w<2?w:-w):w)*Math.PI/10,6,[],x,y);}
            if(p===2){waves=2;shots=fan(a+(w?.25:-.25),5,.3);}
        }
        // Wait for enough bomb slots rather than silently skipping the second barrage.
        const freeBombs=this.pattern('bombCap',4)-activeBombs.filter(b=>b.owner===this&&!b.done).length;
        if(bombs.length>0 && freeBombs<Math.min(bombs.length,this.pattern('bombCap',4))) return false;
        bombs=bombs.slice(0,Math.max(0,freeBombs));
        const cap=this.pattern('cap',stats[this.artRow].cap);
        const freeShots=cap-projectiles.filter(q=>q.owner===this&&!q.done).length;
        if(shots.length>0 && freeShots<=0) return false;
        shots=shots.slice(0,Math.max(0,freeShots));
        // Snap bomb targets to clear room-local ground, not pillars or corridors.
        const room=world.rooms[this.roomId];
        const placed=[];
        for(const b of bombs){
            if(b.rolling){
                const distance=Math.hypot(b.x-x,b.y-y);
                const angle=Math.atan2(b.y-y,b.x-x);
                const reach=Math.max(0,walls.castRay(x,y,[Math.cos(angle),Math.sin(angle)],distance)-10);
                b.x=x+Math.cos(angle)*reach;b.y=y+Math.sin(angle)*reach;
            }
            const q=safePlacement(world,walls,tileSize,room,8,placed.map(p=>({x:p.x-20,y:p.y-20,size:40})),{x:b.x-4,y:b.y-4});
            if(q)placed.push({...b,x:q.x+4,y:q.y+4});
        }
        bombs=placed;
        this.plan={shots,bombs,dash,waves};this.warning=[];
        // Only show the directions that can actually be emitted at this wave.
        // Projectile aim previews are intentionally omitted; dash and hazard warnings remain.
        for(const bomb of bombs){
            this.warning.push({kind:'ring',x:bomb.x,y:bomb.y,width:this.pattern('radius',50)*2});
            if(bomb.rolling)this.warning.push({kind:'lane',x,y,angle:Math.atan2(bomb.y-y,bomb.x-x),length:Math.hypot(bomb.x-x,bomb.y-y),width:20});
        }
        if(dash)this.warning.push({kind:'lane',...dash,width:(Math.abs(Math.cos(dash.angle))+Math.abs(Math.sin(dash.angle)))*(this.size+player.size)});
        this.updateDirection(Math.cos(a),Math.sin(a));
        return true;
    }
    release(projectiles,bombs) {
        const s=stats[this.artRow], cap=this.pattern('cap',s.cap);
        let count=projectiles.filter(q=>q.owner===this&&!q.done).length;
        for(const shot of this.plan.shots) {
            if(count>=cap)break;
            projectiles.push(new BossShot(this,shot.x,shot.y,shot.angle,{damage:this.damage*this.pattern('projectileDamage',this.artRow===1||this.artRow===3?.5:1),speed:this.pattern('projectileSpeed',s.shotSpeed)*(shot.homing?.65:1),size:this.pattern('projectileSize',16),radius:this.pattern('projectileRadius',3),brightness:this.pattern('brightness',1),life:this.artRow===2?this.pattern('life',180):180,bounces:shot.bounces??0,homing:shot.homing?this.pattern('homing',1)*Math.PI/180:0}));count++;
        }
        let active=bombs.filter(b=>b.owner===this&&!b.done).length;
        for(const b of this.plan.bombs){if(active>=this.pattern('bombCap',4))break;
            const [x,y]=center(this);bombs.push(new BossBomb(this,b.x,b.y,{damage:this.damage,fuse:b.fuse??this.pattern('fuse',78),radius:this.pattern('radius',50),fireRadius:this.pattern('fireRadius',45),fireDuration:this.pattern('fireDuration',120),fireDamage:this.damage*this.pattern('fireDamage',.5),fireInterval:this.pattern('fireTick',30),size:this.pattern('bombSize',20),brightness:this.pattern('bombBrightness',1),flight:b.flight,rolling:b.rolling,startX:b.flight?x:b.x,startY:b.flight?y:b.y}));active++;
        }
        this.warning=[];
    }
    moveDash(player,world,walls,tileSize,enemies,time) {
        const dash=this.plan.dash;if(!dash)return false;
        const travel=Math.min(dash.remaining,this.pattern('dashSpeed',9)*time),steps=Math.max(1,Math.ceil(travel/2));
        for(let i=0;i<steps;i++){
            const x=this.x+Math.cos(dash.angle)*travel/steps,y=this.y+Math.sin(dash.angle)*travel/steps;
            if(!this.canMoveTo(x,y,world,tileSize,walls,enemies)){
                // The boss slams into a wall at the end of a dash.
                const [cx,cy]=center(this);shakeScreenAt(cx,cy,7,20);
                dash.remaining=0;break;
            }
            this.x=x;this.y=y;dash.remaining-=travel/steps;
            if(!dash.hit&&player.stats.isAlive()&&overlap(this,player)){player.takeDamage(this.damage);dash.hit=true;}
        }
        this.updateDirection(Math.cos(dash.angle),Math.sin(dash.angle));this.updateAnimation(true,time);
        return dash.remaining>0.01;
    }
    updatePattern(player,world,walls,tileSize,others,enemies,projectiles,bombs,spritesByType,time) {
        if(!this.isAlive()||!player.stats.isAlive())return;
        time=Math.max(0,Math.min(3,time));if(!time)return;
        if(this.enraged&&!this.phaseTwo){this.phaseTwo=true;this.state='RECOVER';this.phaseFlash=45;this.timer=45;this.warning=[];this.plan=null;}
        this.phaseFlash=Math.max(0,(this.phaseFlash??0)-time);
        if(this.phaseTwo&&this.summoned<2)this.summon(player,world,walls,tileSize,enemies,spritesByType);
        if(this.state==='MOVE'||this.state==='BETWEEN'&&!(this.artRow===1&&this.attack===4&&this.wave<3)){
            this.updateCombatMovement(player,world,tileSize,walls,[...others,{x:player.x,y:player.y,size:player.size,isAlive:()=>true}],time);
        } else if(this.state==='ATTACK'&&this.plan?.dash&&this.moveDash(player,world,walls,tileSize,others,time))return;
        else this.updateAnimation(false,time);
        this.timer-=time;if(this.timer>0)return;
        if(this.state==='MOVE'){
            this.attack=this.selectAttack();this.lastAttack=this.attack;this.castSerial=(this.castSerial??0)+1;this.wave=0;
            if(this.planWave(player,world,walls,tileSize,others,projectiles,bombs)){
                this.state='WINDUP';this.timer=this.pattern('warning',42);
            }else{this.state='BETWEEN';this.timer=12;}
        }else if(this.state==='BETWEEN'){
            if(this.planWave(player,world,walls,tileSize,others,projectiles,bombs)){
                this.state='WINDUP';this.timer=Math.max(20,this.pattern('warning',42)*.7);
            }else this.timer=12;
        }else if(this.state==='WINDUP'){
            this.release(projectiles,bombs);this.state='ATTACK';this.timer=this.plan.dash?0:12;
            // A small rumble each time the boss unleashes an attack.
            {const [cx,cy]=center(this);shakeScreenAt(cx,cy,2.5,12);}
        }else if(this.state==='ATTACK'){
            if(++this.wave<this.plan.waves){this.state='BETWEEN';this.timer=(this.plan.dash?this.pattern('dashPause',24):this.pattern('wavePause',30))*this.pattern('attackRate',1);}
            else {this.state='RECOVER';this.timer=this.pattern('recovery',45);}
        }else {this.state='MOVE';this.timer=this.pattern('moveTime',75)*this.pattern('attackRate',1);}
    }
    // A developer resize may otherwise invalidate an already-locked dash warning.
    tryResize(size,world,tileSize,walls,others=[],player=null) {
        if(size!==this.size && (this.state==='WINDUP'||this.state==='ATTACK')) {this.pendingSize=size;return false;}
        return super.tryResize(size,world,tileSize,walls,others,player);
    }
    resetAttack(){this.state='MOVE';this.timer=60;this.warning=[];this.plan=null;}
    displayWarnings() {
        if(!this.isAlive())return;
        for(const w of this.warning){if(w.kind==='ring'){bossEffect(this.artRow,2,w.x,w.y,w.width,w.width,190);continue;}
            if(w.length<=0)continue;
            push();translate(w.x,w.y);rotate(w.angle);
            const step=w.length<=90?w.length:32;for(let d=0;d<w.length;d+=step){const width=Math.min(step,w.length-d);bossEffect(this.artRow,3,d+width/2,0,width,w.width*2,175);}pop();
        }
    }
    display() {
        const [x,y]=center(this),s=this.size*1.2*(this.visualScale??1), prefix='bosses/'+this.type;
        const hitColor=this.hitFlash>0?[255,105,105]:null;
        if(this.phaseTwo)bossEffect(this.artRow,7,x,y,s*1.15,s*1.15,125);
        if(this.phaseFlash>0){
            drawArt(prefix+'-poses.png',4,0,5,1,x-s/2,y-s/2,s,s,255,hitColor,this.brightness);
        }else if(this.state==='MOVE'||this.state==='BETWEEN'||this.plan?.dash&&this.state==='ATTACK'){
            if(this.state==='ATTACK'&&this.plan?.dash){
                const dash=this.plan.dash;
                drawArt(prefix+'-move.png',this.walkFrame,directions.indexOf(this.direction),2,8,
                    x-s/2-Math.cos(dash.angle)*20,y-s/2-Math.sin(dash.angle)*20,s,s,80,null,this.brightness);
            }
            drawArt(prefix+'-move.png',this.walkFrame,directions.indexOf(this.direction),2,8,x-s/2,y-s/2,s,s,255,hitColor,this.brightness);
        }else{
            const cast=this.attack%2===0?1:2;
            const pose=this.state==='WINDUP'?1:this.state==='ATTACK'?cast:this.state==='RECOVER'?3:this.phaseTwo?4:0;
            drawArt(prefix+'-poses.png',pose,0,5,1,x-s/2,y-s/2,s,s,255,hitColor,this.brightness);
        }
    }
}
export function spawnFloorBoss(world,room,tileSize,sprites,tier,random=Math.random,balance=null){
    const [x,y]=room.markers.B[0];
    const arena=arenaArtIndex(room.templateId);
    const type=MINIBOSS_TYPES[arena>=0?arena%4:(Math.max(1,Math.floor(tier))-1)%4];
    const boss=new FloorBoss((room.x+x+.5)*tileSize-25,(room.y+y+.5)*tileSize-25,sprites[type]||{},tier,random,balance,type);
    boss.roomId=room.id;return boss;
}
