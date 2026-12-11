import { Miniboss, MINIBOSS_TYPES } from './miniboss.js';
import { arenaArtIndex } from '../world/floorBossRooms.js';
import { Enemy } from './enemy.js';
import { gameSettings } from '../config/gameSettings.js';
import { safePlacement } from '../config/debugSettings.js';
import { drawArt } from '../rendering/spriteArt.js';
import { shakeScreenAt } from '../rendering/camera.js';
import { BossShot, BossBomb, bossEffect, BOSS_EFFECTS, BOSS_BLAST, BOSS_FIRE, MILESTONE_EFFECTS, BossHazard, milestoneEffect } from '../combat/bossAttacks.js';

const names=['Bone Warden','Goblin Siege Chief','Slime Hydra','Eclipse Bat'];

// Testing shortcuts explicitly select an arena, regardless of the run's order.
export function bossTestingRows(startFight) {
    return [...Array.from({length:8}, (_, index) => ({
        label: names[index % 4] + (index >= 4 ? ' (alternate)' : ''),
        confirm: true,
        action: () => startFight(index + 1)
    })), ...[[9, 'Floor 5: Twin Wardens'], [10, 'Floor 5: Abyssal Twins'],
        [11, 'Floor 10: Architect (Stage I)'], [12, 'Floor 10: Architect (Stage II)'],
        [13, 'Floor 10: Architect (Stage III)']].map(([id,label]) => ({label, confirm:true, action:()=>startFight(id)}))];
}
const directions=['south','southwest','west','northwest','north','northeast','east','southeast'];
const stats=[{hp:28,damage:3,speed:.75,shotSpeed:2.8,cap:150},
    {hp:40,damage:4,speed:1.1,shotSpeed:3.3,cap:150},
    {hp:55,damage:3,speed:.85,shotSpeed:2.1,cap:150},
    {hp:65,damage:4,speed:1.5,shotSpeed:3,cap:150}];
export const BOSS_ART_PATHS=[BOSS_EFFECTS,BOSS_BLAST,BOSS_FIRE,MILESTONE_EFFECTS,...["frost","flame","venom","void","architect"].map(t=>`bosses/${t}.png`),...MINIBOSS_TYPES.flatMap(type=>[`bosses/${type}-move.png`,`bosses/${type}-poses.png`])];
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
    define('projectileSize','Projectile size',16,8,100,1);
    define('projectileRadius','Projectile hit radius',3,1,25,1);
    define('projectileDamage','Projectile damage multiplier',.5,0,3,.1);
    define('brightness','Projectile brightness',1,0,1.5,.05);
    define('cap','Active projectile cap',stats[i].cap,5,500,1);
    define('count','Fan / wave count multiplier',1,.5,1.5,.1);
    define('spread','Spread multiplier',1,.75,1.5,.05);
    define('wavePause','Wave pause (frames)',10,5,90,1);
    define('life','Projectile lifetime (frames)',600,60,7200,5);
    define('range','Travel limit (0 = unlimited)',0,0,4000,25);
    if(i===1) {
        define('bombCap','Active bombs / fire cap',12,1,24,1);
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
        define('bounces','Maximum bounces',4,0,12,1);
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
        if(this.comboQueue?.length){const next=this.comboQueue.shift();if(choices.includes(next)&&this.pattern('attack'+next,1)>0)return next;}
        const chains=this.milestone==='architect'?[[[0,2],[1,3]],[[5,6],[4,7]],[[10,9],[7,11]]][this.stage-1]:this.milestone?[]:[[[2,0,1]],[[0,2,1]],[[0,2,1]],[[2,0,1]]][this.artRow];
        if(chains.length&&this.random()<.25){const chain=chains[Math.floor(this.random()*chains.length)];if(choices.includes(chain[0])&&chain.every(i=>this.pattern('attack'+i,1)>0)){this.comboQueue=chain.slice(1);return chain[0];}}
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
            if(p===0){waves=3;shots=this.ring(a+(this.castSerial??0)*.43+w*.26,12,[0,1],x,y);}
            if(p===1){waves=3;for(let i=0;i<4;i++)shots.push(...fan(i*Math.PI/2+((this.castSerial??0)%2)*Math.PI/4+w*Math.PI/8,3,Math.PI/12));}
            if(p===2){waves=3;shots=fan(a,5,Math.PI/12);}
            if(p===3){waves=4;shots=this.ring(a+w*Math.PI/16,16,[0,1,8,9],x,y);}
            if(p===4){waves=3;const side=a+(w%2?1:-1)*Math.PI/2;for(let i=-1;i<=1;i++)shots.push(...fan(a,3,.10,x+Math.cos(side)*18+i*Math.cos(a+Math.PI/2)*15,y+Math.sin(side)*18+i*Math.sin(a+Math.PI/2)*15));}
        } else if(this.artRow===1) {
            if(p===0||p===3){waves=3;if(p===3&&w===2)shots=fan(a,7,.18);else for(let i=0;i<3;i++){const angle=a+(i-1.5)*Math.PI*7/18+w*.6;  bombs.push({x:px+Math.cos(angle)*90,y:py+Math.sin(angle)*90,fuse:this.pattern('fuse',78)+i*this.pattern('stagger',18)});}}
            if(p===1){waves=3;shots=fan(a,7,Math.PI/12);}
            if(p===2){waves=3;bombs.push({x:px+(player.vx||0)*12,y:py+(player.vy||0)*12,flight:24});}
            if(p===4){
                waves=6;
                if(w===0) this.rollingLane={x,y,angle:a};
                if(w<4){
                    const lane=this.rollingLane;
                    bombs.push({x:lane.x+Math.cos(lane.angle)*(60+w*50),y:lane.y+Math.sin(lane.angle)*(60+w*50),flight:18,rolling:true});
                }else shots=fan(a,5,.23);
            }
        } else if(this.artRow===2) {
            const bounce={bounces:this.pattern('bounces',2)};
            if(p===0){waves=3;shots=[...fan(a-.45,4,Math.PI/9,x,y,bounce),...fan(a+.45,4,Math.PI/9,x,y,bounce)];}
            if(p===1||p===3){waves=p===3?4:3;shots=fan(a+(w-1)*.5,p===3?10:8,Math.PI/(p===3?10:8),x+(p===3?(w%2?12:-12):0),y,bounce);}
            if(p===2){waves=3;shots=[...fan(a,4,.35),...fan(a,1,0,x,y,{homing:true})];}
            if(p===4){waves=3;shots=fan(a,5,.27,x+(w-1)*16,y-8,bounce);if(w===2)shots.push(...fan(a,1,0,x,y,{homing:true}));}
        } else {
            if(p===0||p===3){waves=p===0?3:4;let angle=a;if(p===3){
                    const base=Math.round(a/(Math.PI/2))*Math.PI/2;
                    angle=base+(w===0?0:w===1?Math.PI/4:-Math.PI/4);
                }
                // Lock the exact collision-limited lane, including the boss body.
                const limit=this.pattern('dashDistance',330);let length=0;
                for(let d=2;d<=limit;d+=2){if(!this.canMoveTo(this.x+Math.cos(angle)*d,this.y+Math.sin(angle)*d,world,tileSize,walls,enemies))break;length=d;}
                dash={x,y,angle,length,remaining:length,hit:false};
                if(p===3&&w>0)shots=fan(angle+Math.PI,4,.3);
            }
            if(p===1||p===4){waves=p===4?8:6;shots=this.ring(a+(p===4?(w<4?w:-w):w)*Math.PI/10,8,[],x,y);}
            if(p===2){waves=3;shots=fan(a+(w%2?.25:-.25),5,.3);}
        }
        // Wait for enough bomb slots rather than silently skipping the second barrage.
        const freeBombs=this.pattern('bombCap',12)-activeBombs.filter(b=>b.owner===this&&!b.done).length;
        if(bombs.length>0 && freeBombs<Math.min(bombs.length,this.pattern('bombCap',12))) return false;
        bombs=bombs.slice(0,Math.max(0,freeBombs));
        const cap=this.pattern('cap',stats[this.artRow].cap);
        const freeShots=cap-projectiles.filter(q=>q.owner===this&&!q.done).length;
        if(shots.length>0 && freeShots<Math.min(cap,shots.length)) return false;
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
            projectiles.push(new BossShot(this,shot.x,shot.y,shot.angle,{damage:this.damage*this.pattern('projectileDamage',.5),speed:this.pattern('projectileSpeed',s.shotSpeed)*(shot.homing?.65:1),size:this.pattern('projectileSize',16),radius:this.pattern('projectileRadius',3),brightness:this.pattern('brightness',1),life:this.pattern('life',600),maxDistance:this.pattern('range',0)||Infinity,bounces:shot.bounces??0,milestoneRow:shot.milestoneRow,artRow:shot.artRow,homing:shot.homing?this.pattern('homing',1)*Math.PI/180:0}));count++;
        }
        let active=bombs.filter(b=>b.owner===this&&!b.done).length;
        for(const b of this.plan.bombs){if(active>=this.pattern('bombCap',12))break;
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
        if(!this.milestone&&this.enraged&&!this.phaseTwo){this.phaseTwo=true;this.comboQueue=[];this.state='RECOVER';this.phaseFlash=45;this.timer=45;this.warning=[];this.plan=null;}
        this.phaseFlash=Math.max(0,(this.phaseFlash??0)-time);
        if(this.phaseTwo&&this.summoned<2&&!this.milestone)this.summon(player,world,walls,tileSize,enemies,spritesByType);
        if(this.state==='MOVE'||this.state==='BETWEEN'&&!(this.artRow===1&&this.attack===4&&this.wave<4)){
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
                this.state='WINDUP';this.timer=this.plan.dash||this.plan.bombs.length||this.plan.hazards?.length?Math.max(20,this.pattern('warning',42)*.7):4;
            }else this.timer=12;
        }else if(this.state==='WINDUP'){
            this.release(projectiles,bombs);this.state='ATTACK';this.timer=this.plan.dash?0:this.plan.bombs.length||this.plan.hazards?.length?12:4;
            // A small rumble each time the boss unleashes an attack.
            {const [cx,cy]=center(this);shakeScreenAt(cx,cy,2.5,12);}
        }else if(this.state==='ATTACK'){
            if(++this.wave<this.plan.waves){this.state='BETWEEN';this.timer=(this.plan.dash?this.pattern('dashPause',24):this.pattern('wavePause',10))*this.pattern('attackRate',1);}
            else {this.state='RECOVER';this.timer=this.pattern('recovery',45);}
        }else {this.state='MOVE';this.timer=this.pattern('moveTime',75)*this.pattern('attackRate',1);}
    }
    // A developer resize may otherwise invalidate an already-locked dash warning.
    tryResize(size,world,tileSize,walls,others=[],player=null) {
        if(size!==this.size && (this.state==='WINDUP'||this.state==='ATTACK')) {this.pendingSize=size;return false;}
        return super.tryResize(size,world,tileSize,walls,others,player);
    }
    resetAttack(){this.state='MOVE';this.timer=60;this.warning=[];this.plan=null;this.comboQueue=[];if(this.milestone)this.nextCombo=null;}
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
    if(arena>=8)return spawnFloorBosses(world,room,tileSize,sprites,tier,random,balance)[0];
    const type=MINIBOSS_TYPES[arena>=0?arena%4:(Math.max(1,Math.floor(tier))-1)%4];
    const boss=new FloorBoss((room.x+x+.5)*tileSize-25,(room.y+y+.5)*tileSize-25,sprites[type]||{},tier,random,balance,type);
    boss.roomId=room.id;return boss;
}

const MILESTONE_NAMES={frost:'Cryos, Frost Warden',flame:'Ignis, Flame Warden',venom:'Venom, Abyssal Beast',void:'Void, Abyssal Beast',architect:'The Eternal Architect'};
const MILESTONE_TYPES=['frost','flame','venom','void','architect'];
const MILESTONE_ATTACKS={
    frost:['Ice Shotgun','Crystal Fields','Frost Walls','Frost Shockwaves','Frozen Crossfire'],
    flame:['Flame Shotgun','Fire Rings','Fire Dash','Burning Barrage','Inferno Crossfire'],
    venom:['Acid Shotgun','Toxic Pools','Toxic Rings','Acid Tide','Poison Convergence'],
    void:['Shadow Shotgun','Vortex','Teleport Strike','Shadow Clones','Void Spiral'],
    architect:['Stone Volley','Construction Pillars','Seismic Rings','Rune Walls','Reconstruction Grid','Dungeon Awakening','Elemental Barrage','Falling Masonry','Dungeon Legion','Core Overload','Gravity Collapse','Annihilation Spiral','Unmaking']
};
export const ARCHITECT_STAGES=[[0,1,2,3],[2,3,4,5,6,7,8],[7,8,9,10,11,12]];
for(const key of MILESTONE_TYPES){
    const prefix='Minibosses.'+key+'.',final=key==='architect';
    const define=(name,label,value,min,max,step)=>gameSettings.define(prefix+name,label,value,min,max,step);
    define('health','Health multiplier',1,.1,20,.25);define('damage','Damage multiplier',1,0,20,.25);
    define('speed','Speed multiplier',1,.25,3,.25);define('size','Physical size multiplier',1,.5,1.5,.1);
    define('brightness','Sprite brightness',1,0,3,.05);define('xp','XP reward multiplier',1,0,20,.25);define('gold','Gold reward multiplier',1,0,20,.25);
    const pattern=(name,label,value,min,max,step)=>define('Patterns.'+name,label,value,min,max,step);
    pattern('cap','Active projectile cap',final?300:100,5,500,1);
    pattern('life','Projectile lifetime (frames)',600,60,3600,5);
    pattern('range','Travel limit (0 = unlimited)',0,0,4000,25);
    pattern('projectileSpeed','Projectile speed',final?3:2.8,.5,8,.1);
    pattern('projectileSize','Projectile sprite size',16,8,100,1);
    pattern('projectileRadius','Projectile hit radius',4,1,25,1);
    pattern('projectileDamage','Projectile damage multiplier',.5,0,3,.1);
    pattern('warning','Warning duration (frames)',42,20,150,2);
    pattern('moveTime','Movement interval (frames)',final?65:85,20,240,5);
    pattern('recovery','Recovery (frames)',60,15,150,5);
    pattern('wavePause','Wave pause (frames)',16,5,90,1);
    pattern('count','Projectile count multiplier',1,.5,1.5,.1);
    pattern('spread','Spread multiplier',1,.75,1.5,.05);
    pattern('hazardCap','Active hazard cap',final?32:14,4,60,1);
    pattern('summonCap','Active summoned enemies',final?6:2,0,12,1);
    pattern('dashDistance','Dash distance',200,75,400,5);pattern('dashSpeed','Dash speed',8,3,12,.5);
    if(final){pattern('stage2','Stage II health fraction',.7,.4,.9,.01);pattern('stage3','Stage III health fraction',.35,.1,.39,.01);}
    for(const [i,name] of MILESTONE_ATTACKS[key].entries())pattern('attack'+i,name+' weight',1,0,3,.25);
}

/** The milestone encounters share the ordinary movement/collision and wave scheduler. */
export class MilestoneBoss extends FloorBoss {
    constructor(x,y,sprites,tier,random,balance,key){
        const row=MILESTONE_TYPES.indexOf(key);
        super(x,y,sprites,tier,random,balance,['skeleton','goblin','slime','bat','skeleton'][row]);
        this.milestone=key;this.milestoneRow=row;this.name=MILESTONE_NAMES[key];
        this.balancePrefix='Minibosses.'+key;
        this.baseHealth=this.maxHealth=this.health=key==='architect'?310:85;
        this.baseDamage=this.damage=key==='architect'?9:5;
        this.baseSpeed=this.speed=key==='architect'?.65:1.05;
        this.baseSize=this.size=key==='architect'?80:50;
        this.hitbox={x:0,y:0,w:this.size,h:this.size};
        this.stage=1;this.timer=75;this.castSerial=0;this.nextCombo=null;this.comboCount=0;
    }
    get enraged(){return this.milestone==='architect'?this.stage===3:Boolean(this.partner&&!this.partner.isAlive());}
    takeDamage(amount,source={}){
        if(this.milestone!=='architect'||source.debugKill){super.takeDamage(amount,source);return;}
        if(this.phaseFlash>0)return;
        if(this.stage===3){super.takeDamage(amount,source);return;}
        const threshold=this.maxHealth*this.pattern(this.stage===1?'stage2':'stage3',this.stage===1?.7:.35);
        if(this.phaseFlash>0||this.health<=threshold)return;
        const effective=source.spell==='fire_bolt'&&this.balance?amount*(1-this.setting('fireResistance',.2)):amount;
        super.takeDamage(Math.min(effective,this.health-threshold),{...source,spell:undefined});
    }
    get glowColor(){return [[.3,.7,1],[1,.4,.1],[.45,1,.2],[.7,.3,1],[.4,.8,1]][this.milestoneRow];}
    availableAttacks(){return this.milestone==='architect'?ARCHITECT_STAGES[this.stage-1]:[0,1,2,3,4];}
    selectAttack(){
        if(this.nextCombo!==null){const attack=this.nextCombo;this.nextCombo=null;return attack;}
        if(this.partner?.isAlive()&&this.partner.state==='MOVE'&&this.partner.nextCombo===null&&++this.comboCount%3===0){
            // The hazard caster starts first; its partner follows with a targeted volley.
            const attack=this.milestone==='frost'||this.milestone==='venom'?1:0;
            const follow=attack===1?0:1;
            if(this.pattern('attack'+attack,1)>0&&this.partner.pattern('attack'+follow,1)>0){
                this.partner.nextCombo=follow;
                this.partner.timer=attack===1?40:15;
                return attack;
            }
        }
        return super.selectAttack();
    }
    updatePattern(player,world,walls,tileSize,others,enemies,projectiles,bombs,spritesByType,time){
        if(!this.isAlive())return;
        this.context={enemies,spritesByType,player,world,walls,tileSize};
        if(this.milestone==='architect'){
            const fraction=this.health/this.maxHealth;
            const desired=fraction<=this.pattern('stage3',.35)+1e-6?3:fraction<=this.pattern('stage2',.7)+1e-6?2:1;
            if(desired>this.stage){
                // Advance one phase at a time, even with a very large player hit.
                this.stage++;this.phaseFlash=75;this.state='RECOVER';this.timer=75;this.warning=[];this.plan=null;
                this.lastAttack=-1;this.comboQueue=[];
                for(const q of [...projectiles,...bombs])if(q.owner===this){q.done=true;q.dispose?.();}
                shakeScreenAt(...center(this),7,30);
            }
        }else if(this.partner&&!this.partner.isAlive()&&!this.survivor){
            this.survivor=true;this.nextCombo=null;this.phaseFlash=45;this.timer=45;this.state='RECOVER';this.plan=null;this.warning=[];
        }
        super.updatePattern(player,world,walls,tileSize,others,enemies,projectiles,bombs,spritesByType,time);
    }
    spawnReinforcements(count){
        const {player,world,walls,tileSize,enemies,spritesByType}=this.context;
        const room=world.rooms[this.roomId];
        const cap=this.pattern('summonCap',6);
        const active=enemies.filter(e=>e.summonedBy===this&&e.isAlive()).length;
        for(let i=0;i<Math.min(count,cap-active);i++){
            const type=MINIBOSS_TYPES[(this.castSerial+i)%4];
            const mob=new Enemy(0,0,spritesByType[type]||{},{type,health:2,speed:1,random:this.random,balance:this.balance});
            const [x,y]=center(this),a=TAU*i/count+this.castSerial;
            const size=mob.setting('size',mob.size);
            const pos=safePlacement(world,walls,tileSize,room,size,[player,...enemies.filter(e=>e.isAlive())],{x:x+Math.cos(a)*105,y:y+Math.sin(a)*105});
            if(!pos)continue;
            Object.assign(mob,pos,{roomId:this.roomId,summonedBy:this,xpAmount:10,size,hitbox:{x:0,y:0,w:size,h:size}});
            mob.syncBalance(world,tileSize,walls,enemies,player);enemies.push(mob);
        }
    }
    planWave(player,world,walls,tileSize,enemies,projectiles=[],activeBombs=[]){
        const [x,y]=center(this),[px,py]=center(player),a=Math.atan2(py-y,px-x),w=this.wave,p=this.attack;
        const room=world.rooms[this.roomId];
        let shots=[],hazards=[],waves=1,dash=null,summons=0,teleport=null;
        const fan=(angle,n,spread,opts={})=>this.fan(angle,n,spread,x,y,opts);
        const ring=(angle,n,gaps=[],opts={})=>this.ring(angle,n,gaps,x,y).map(s=>({...s,...opts}));
        const hazard=(hx,hy,opts={})=>{
            const r=opts.radius??24;
            if(opts.solid){hx=(Math.floor(hx/tileSize)+.5)*tileSize;hy=(Math.floor(hy/tileSize)+.5)*tileSize;}
            const col=Math.floor(hx/tileSize),row=Math.floor(hy/tileSize);
            const clear=world.isFloor(col,row)&&world.roomIds.get(col,row)===this.roomId&&!walls.overlaps({x:hx-4,y:hy-4,w:8,h:8});
            const pos=clear?{x:hx-4,y:hy-4}:safePlacement(world,walls,tileSize,room,8,[],{x:hx-4,y:hy-4});
            if(pos&&!hazards.some(h=>Math.hypot(h.x-pos.x-4,h.y-pos.y-4)<16))hazards.push({x:pos.x+4,y:pos.y+4,radius:r,row:this.milestoneRow,...opts});
        };
        const lane=(angle,width=14,length=250)=>{
            const reach=Math.min(length,walls.castRay(x,y,[Math.cos(angle),Math.sin(angle)],length));
            if(reach>10)hazards.push({x,y,row:this.milestoneRow,radius:width,length:reach,angle,warning:38,duration:22});
        };
        const dashAt=angle=>{
            let length=0;const limit=this.pattern('dashDistance',200);
            for(let d=2;d<=limit;d+=2){if(!this.canMoveTo(this.x+Math.cos(angle)*d,this.y+Math.sin(angle)*d,world,tileSize,walls,enemies))break;length=d;}
            return {x,y,angle,length,remaining:length,hit:false};
        };
        if(this.milestone==='architect'){
            switch(p){
            case 0: waves=3;shots=fan(a,7,.2);break;
            case 1: waves=3;for(let i=-2;i<=2;i++)hazard(px+i*45,py+(w-1)*50,{kind:'pillar',radius:21,warning:45,solid:true,duration:110});break;
            case 2: waves=3;shots=ring(a+w*.25,16,[0,1,8,9]);break;
            case 3: waves=3;for(let i=-2;i<=2;i++)if(i!==w-1)lane(a+i*.32,13,270);break;
            case 4: waves=3;for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)if((i+j+w)%2===0)hazard(px+i*48,py+j*48,{kind:'pillar',radius:19,warning:50,solid:(i+j)%4===0,duration:(i+j)%4===0?110:24});break;
            case 5: summons=4;waves=2;if(w===1){summons=0;shots=ring(a,14,[0,1,7,8]);}break;
            case 6: waves=4;shots=fan(a+(w-1.5)*.12,7,.24,{milestoneRow:w, bounces:w===2?3:0});break;
            case 7: waves=2;for(let i=0;i<4;i++){const angle=i*TAU/4+w*.7;hazard(px+Math.cos(angle)*65,py+Math.sin(angle)*65,{kind:'pillar',radius:29,warning:45+i*5});}break;
            case 8: waves=2;summons=w===0?3:0;shots=ring(a+w*.4,12,[0,1]);break;
            case 9: waves=3;lane(a+(w-1)*.35,22,400);break;
            case 10: waves=2;hazard(px,py,{radius:65,warning:45,duration:54,pull:1.2,kind:'vortex'});if(w===1)shots=ring(a,14,[0,1]);break;
            case 11: waves=8;shots=[...ring(a+w*.36,8,[0,1]),...ring(a-w*.36+Math.PI/8,8,[4,5])];break;
            case 12: waves=5;if(w<2){for(let i=0;i<5;i++)hazard(px+Math.cos(i*TAU/5+w)*80,py+Math.sin(i*TAU/5+w)*80,{kind:'pillar',radius:27,warning:48});}else if(w<4){for(let i=-2;i<=2;i++)if(i!==0)lane(a+i*.4,16,300);}else shots=ring(a,24,[0,1,2,12,13,14]);break;
            }
        }else{
            const key=this.milestone,venom=key==='venom',voidBoss=key==='void',frost=key==='frost';
            switch(p){
            case 0: waves=3;shots=fan(a,venom?5:7,.22,{bounces:venom?3:0});break;
            case 1: waves=3;
                if(key==='flame')shots=ring(a+w*.35,12,[0,1]);
                else if(voidBoss)hazard(px,py,{radius:52,warning:42,duration:50,pull:.9,kind:'vortex'});
                else for(let i=-1;i<=1;i++)hazard(px+i*50,py+(w-1)*50,{radius:22,kind:frost?'pillar':'pool',solid:frost,duration:venom?120:frost?90:32});
                break;
            case 2: waves=3;
                if(key==='flame')dash=dashAt(a);
                else if(voidBoss){const pos=safePlacement(world,walls,tileSize,room,this.size,[player,...enemies.filter(e=>e!==this&&e.isAlive())],{x:px+Math.cos(a+w*2)*90-this.size/2,y:py+Math.sin(a+w*2)*90-this.size/2});if(pos)teleport=pos;shots=fan(a,5,.24);}
                else if(frost){for(let i=-2;i<=2;i++)if(i!==w-1)lane(a+i*.28,12,220);}
                else shots=ring(a+w*.4,14,[0,1],{bounces:2});
                break;
            case 3: waves=4;
                if(voidBoss){for(let i=-1;i<=1;i++)hazard(px+i*50,py+(w%2?45:-45),{radius:18,warning:40,kind:'clone'});}
                else shots=ring(a+w*.4,12,[0,1],{bounces:venom?2:0});break;
            case 4: waves=4;shots=[...fan(a+w*.18,5,.24),...ring(a-w*.24,10,[0,1])];break;
            }
            if(this.survivor&&w===waves-1&&this.partner){shots.push(...fan(a,5,.26,{milestoneRow:this.partner.milestoneRow}));}
        }
        const cap=this.pattern('cap',this.milestone==='architect'?300:100);
        const free=cap-projectiles.filter(q=>q.owner===this&&!q.done).length;
        if(shots.length&&free<Math.min(cap,shots.length))return false;
        const hazardCap=this.pattern('hazardCap',32),freeHazards=hazardCap-activeBombs.filter(q=>q.owner===this&&!q.done).length;
        if(hazards.length&&freeHazards<Math.min(hazardCap,hazards.length))return false;
        this.plan={shots:shots.slice(0,Math.max(0,free)),bombs:[],hazards:hazards.slice(0,Math.max(0,freeHazards)),waves,dash,summons,teleport};
        this.warning=dash?[{kind:'lane',...dash,width:this.size}]:[];
        this.updateDirection(Math.cos(a),Math.sin(a));return true;
    }
    release(projectiles,bombs){
        if(this.plan.teleport){const {world,walls,tileSize,enemies,player}=this.context;const {x,y}=this.plan.teleport;
            if(this.canMoveTo(x,y,world,tileSize,walls,[...enemies,{x:player.x,y:player.y,size:player.size,isAlive:()=>true}])){
                Object.assign(this,{x,y});const [cx,cy]=center(this),[px,py]=center(player),angle=Math.atan2(py-cy,px-cx);
                const count=this.plan.shots.length;
                this.plan.shots=this.plan.shots.map((shot,i)=>({...shot,x:cx,y:cy,angle:angle+(i-(count-1)/2)*.24*this.pattern('spread',1)}));
            }
        }
        super.release(projectiles,bombs);
        for(const h of this.plan.hazards)bombs.push(new BossHazard(this,h.x,h.y,{...h,damage:this.damage,occupants:this.context.enemies}));
        if(this.plan.summons)this.spawnReinforcements(this.plan.summons);
    }
    displayWarnings(){
        if(this.state==='WINDUP'&&this.plan?.teleport)milestoneEffect(this.milestoneRow,2,this.plan.teleport.x+this.size/2,this.plan.teleport.y+this.size/2,this.size,this.size,170);
        for(const w of this.warning){if(w.length<=0)continue;push();translate(w.x,w.y);rotate(w.angle);for(let d=0;d<w.length;d+=24){const width=Math.min(24,w.length-d);milestoneEffect(this.milestoneRow,3,d+width/2,0,width,w.width,125);}pop();}
    }
    display(){
        const [x,y]=center(this),s=this.size*1.25*(this.visualScale??1);
        const pose=this.phaseFlash>0?3:this.state==='WINDUP'?1:this.state==='ATTACK'?2:this.walkFrame%2?4:0;
        push();translate(x,y);if(['west','southwest','northwest'].includes(this.direction))scale(-1,1);
        drawArt('bosses/'+this.milestone+'.png',pose,this.milestone==='architect'?this.stage-1:0,5,this.milestone==='architect'?3:1,-s/2,-s/2,s,s,255,this.hitFlash>0?[255,105,105]:null,this.brightness);pop();
    }
}

/** Explicit arena slots keep developer tests and seeded encounters reproducible. */
export function spawnFloorBosses(world,room,tileSize,sprites,tier,random=Math.random,balance=null){
    const arena=arenaArtIndex(room.templateId);
    if(arena<8)return [spawnFloorBoss(world,room,tileSize,sprites,tier,random,balance)];
    const keys=arena===8?['frost','flame']:arena===9?['venom','void']:['architect'];
    const bosses=keys.map((key,i)=>{
        const [x,y]=room.markers.B[i];const size=key==='architect'?80:50;
        const b=new MilestoneBoss((room.x+x+.5)*tileSize-size/2,(room.y+y+.5)*tileSize-size/2,{},tier,random,balance,key);
        b.roomId=room.id;b.timer+=i*65;return b;
    });
    if(bosses.length===2){bosses[0].partner=bosses[1];bosses[1].partner=bosses[0];}
    return bosses;
}
