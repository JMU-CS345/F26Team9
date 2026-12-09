import { drawArt } from "../rendering/spriteArt.js";
import { DIRECTION_VECTORS } from "./spellEffects.js";
import { findPath } from "../world/pathfinding.js";
import { boxInRoom } from "../world/roomEncounter.js";

const ART = {
    fireball: ["effects/fireball-pixel.png",14], mind: ["effects/mind-projectile.png",16],
    stone: ["effects/stone-projectile.png",14], electric: ["effects/expansion-electric.png",4],
    smoke: ["effects/expansion-smoke.png",4], purple: ["effects/expansion-purple.png",4],
    barrier: ["effects/shield-aura.png",3], blast: ["effects/fire-bomb-blast.png",6],
    jar: ["effects/expansion-jar.png",4], cracks: ["effects/expansion-cracks.png",4],
    tornado: ["effects/expansion-tornado.png",4], shadow: ["effects/light-orb-halo.png",1], aimDot: ["effects/expansion-dot.png",1]
};
export const EXPANSION_ART = [...new Set(Object.values(ART).map(a=>a[0]))];
export const center = entity => [entity.x + entity.size / 2, entity.y + entity.size / 2];
const distance = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
const direction = (a,b) => { const d=distance(a,b)||1; return [(b[0]-a[0])/d,(b[1]-a[1])/d]; };
const alive = enemies => enemies.filter(e => e.isAlive() && !e.friendly);
const sight = (walls,a,b) => !walls || distance(a,b)<1 || walls.castRay(...a,direction(a,b),distance(a,b))>=distance(a,b)-1;
const sprite = (kind,x,y,size,age,angle=0,alpha=255,brightness=1) => {
    const [path,frames] = ART[kind] || ART.purple;
    push(); translate(x,y); rotate(angle);
    drawArt(path,Math.floor(age/5)%frames,0,frames,1,-size/2,-size/2,size,size,alpha,null,brightness);
    pop();
};

// Each step tests the complete collision box so movement never skips a thin wall.
export function moveSafely(entity, dx, dy, walls, confine = false) {
    const steps = Math.max(1,Math.ceil(Math.hypot(dx,dy)/2));
    for (let i=0;i<steps;i++) {
        const x=entity.x,y=entity.y;
        entity.x+=dx/steps; entity.y+=dy/steps;
        const box=entity.getHitbox?.() ?? {x:entity.x,y:entity.y,w:entity.size,h:entity.size};
        if (walls?.overlaps(box) || (confine && walls?.world?.roomIds && !boxInRoom(walls.world,entity.roomId,box,walls.tileSize))) {
            entity.x=x; entity.y=y; break;
        }
    }
}

export function buff(player,id) { return player.magicBuffs?.[id] ?? null; }
export function setBuff(player,id,tuning) {
    player.magicBuffs ??= {};
    player.magicBuffs[id] = { ...tuning, remaining: tuning.duration };
}
export function tickBuffs(player,frames) {
    for (const [id,b] of Object.entries(player.magicBuffs ?? {})) {
        const used=Math.min(frames,b.remaining);
        if (id==="heal_spell") player.stats.heal(b.heal * used / b.duration);
        b.remaining-=used;
        if (b.remaining<=0) delete player.magicBuffs[id];
    }
}

// Shared animated effect for spells which are not ordinary projectiles.
export class ExpandedEffect {
    constructor(id, tuning, caster, x, y, dir, walls) {
        this.spell=id; this.t=tuning; this.caster=caster; this.x=x; this.y=y;
        this.dir=dir; this.start=[x,y]; this.age=0; this.nextTick=0;
        this.done=false; this.defeatedEnemies=[]; this.hit=new Set();
        this.initialized=false; this.impactAge=null; this.orbs=[];
        this.target=null; this.travelTarget=null; this.angle=Math.atan2(dir[1],dir[0]);
        const kind=tuning.kind;
        if (["area","fear","buff","control","repulsion","scorch","meteor","cone","blink","dash"].includes(kind)) [this.x,this.y]=center(caster);
        this.start=[this.x,this.y];
        if (kind==="lob" || kind==="wall") {
            const reach=walls?.castRay(x,y,dir,tuning.range) ?? tuning.range;
            this.end=[x+dir[0]*Math.max(0,reach-3),y+dir[1]*Math.max(0,reach-3)];
            if(kind==="wall") [this.x,this.y]=this.end;
        }
        if (kind==="buff") setBuff(caster,id,tuning);
        if (kind==="blink") {
            moveSafely(caster,dir[0]*tuning.range,dir[1]*tuning.range,walls);
            caster.stop?.(); this.end=center(caster);
        }
        if(kind==="repulsion") caster.repelShots=true;
    }
    damage(enemy, amount=this.t.damage) {
        if (!enemy.isAlive() || enemy.friendly) return;
        enemy.takeDamage(amount,{spell:this.spell,x:this.x,y:this.y});
        if(!enemy.isAlive()) this.defeatedEnemies.push(enemy);
    }
    hitArea(enemies,walls,radius=this.t.radius) {
        const origin=[this.x,this.y];
        for(const e of alive(enemies)) {
            const p=center(e);
            if(distance(origin,p)>radius+e.size/4 || !sight(walls,origin,p)) continue;
            this.damage(e);
            if(!e.isAlive()) continue;
            const dir=direction(origin,p), push=(this.t.knockback??0)*(e.isBoss ? .2 : 1);
            if(push) moveSafely(e,dir[0]*push,dir[1]*push,walls,true);
            if(this.t.stun && !e.isBoss) e.stunFrames=Math.max(e.stunFrames??0,this.t.stun);
        }
    }
    initialize(enemies,walls) {
        const t=this.t, kind=t.kind;
        const targets=alive(enemies);
        if(kind==="area") this.hitArea(targets,walls);
        if(kind==="fear") for(const e of targets) if(!e.isBoss) {e.fearFrames=t.duration;e.fearSpeed=t.speed;}
        if(kind==="control") {
            const eligible=targets.filter(e=>!e.isBoss && !e.tutorialDummy && ["goblin","skeleton","slime"].includes(e.type));
            const selected=[];
            while(eligible.length && selected.length<t.count) {
                const distinct=eligible.filter(e=>!selected.some(s=>s.type===e.type));
                const pool=distinct.length?distinct:eligible;
                const e=pool[Math.floor(Math.random()*pool.length)];
                eligible.splice(eligible.indexOf(e),1);selected.push(e);
                e.friendly=true;e.friendlyFrames=t.duration;e.friendlyDodge=t.dodge;e.friendlyTargeting=t.targeting;
                e.swoopFrames=e.rushFrames=0;
            }
        }
        if(kind==="scorch" || kind==="meteor") {
            const count=Math.max(t.minimum,Math.ceil(targets.length*t.fraction));
            if(kind==="meteor") {
                const chosen=targets.slice();
                for(let i=chosen.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[chosen[i],chosen[j]]=[chosen[j],chosen[i]];}
                chosen.length=Math.min(count,chosen.length);
                this.orbs=chosen.map(e=>({target:e,x:center(e)[0],y:center(e)[1]}));
            } else for(let i=0;i<count;i++) {
                const angle=2*Math.PI*i/count, dx=Math.cos(angle)*22,dy=Math.sin(angle)*22;
                const reach=walls?.castRay(this.x,this.y,[dx/22,dy/22],22)??22;
                this.orbs.push({x:this.x+dx*reach/22,y:this.y+dy*reach/22,target:targets[i%targets.length],nextPath:0,path:[],burn:0});
            }
        }
        if(kind==="zap" || kind==="chain") {
            // First hit is based on the original aim, not an omnidirectional search.
            const reach=walls?.castRay(this.x,this.y,this.dir,t.range)??t.range;
            let best=reach;
            for(const e of targets) {
                const [x,y]=center(e), dx=x-this.x,dy=y-this.y;
                const along=dx*this.dir[0]+dy*this.dir[1], across=Math.abs(dx*this.dir[1]-dy*this.dir[0]);
                if(along>=0 && along<=best && across<=e.size/2) {best=along;this.target=e;}
            }
            this.travelTarget=[this.x+this.dir[0]*best,this.y+this.dir[1]*best];
            if(kind==="zap") {
                if(this.target) this.damage(this.target);
                this.end=this.travelTarget;
            }
        }
    }
    update(frames,w,h,walls,enemies=[]) {
        if(this.done)return;
        const t=this.t, kind=t.kind;
        if(!this.initialized) {this.initialized=true;this.initialize(enemies,walls);}
        this.age+=frames;
        if(kind==="lob") {
            const f=Math.min(1,this.age/t.duration);
            this.x=this.start[0]+(this.end[0]-this.start[0])*f;this.y=this.start[1]+(this.end[1]-this.start[1])*f;
            if(f===1 && this.impactAge===null){this.impactAge=this.age;this.hitArea(enemies,walls);}
            this.done=this.impactAge!==null&&this.age-this.impactAge>=24;
        } else if(kind==="cone") {
            [this.x,this.y]=center(this.caster);this.dir=DIRECTION_VECTORS[this.caster.direction]??this.dir;
            this.angle=Math.atan2(this.dir[1],this.dir[0]);
            while(this.nextTick<Math.min(this.age,t.duration)) {
                for(const e of alive(enemies)) {
                    const p=center(e), d=distance([this.x,this.y],p), v=direction([this.x,this.y],p);
                    if(d<=t.range+e.size/4 && v[0]*this.dir[0]+v[1]*this.dir[1]>=Math.cos(t.angle*Math.PI/360) && sight(walls,[this.x,this.y],p))this.damage(e);
                }
                this.nextTick+=Math.max(1,t.interval);
            }
            this.done=this.age>=t.duration;
        } else if(kind==="chain") {
            const a=[this.x,this.y], b=this.travelTarget;
            if(!b){this.done=true;return;}
            const d=distance(a,b), v=direction(a,b), step=Math.min(d,t.speed*frames);
            const next=[this.x+v[0]*step,this.y+v[1]*step];
            if(!sight(walls,a,next)){this.done=true;return;}
            [this.x,this.y]=next;
            if(step>=d){
                if(!this.target?.isAlive() || distance(center(this.target),b)>this.target.size/2+t.radius){this.done=true;return;}
                this.damage(this.target);this.hit.add(this.target);
                if(this.hit.size>=t.count){this.done=true;return;}
                this.target=alive(enemies).filter(e=>!this.hit.has(e)&&distance(center(e),b)<=t.jumpRange&&sight(walls,b,center(e)))
                    .sort((e,f)=>distance(center(e),b)-distance(center(f),b))[0];
                this.travelTarget=this.target?center(this.target):null;
            }
        } else if(kind==="tornado") {
            if(this.age>=this.nextTurn || this.nextTurn===undefined){this.angle+=(Math.random()-.5)*2.5;this.nextTurn=this.age+30;}
            const dx=Math.cos(this.angle)*t.speed*frames,dy=Math.sin(this.angle)*t.speed*frames;
            if(sight(walls,[this.x,this.y],[this.x+dx,this.y+dy])){this.x+=dx;this.y+=dy;}else this.angle+=Math.PI;
            if(this.age>=this.nextTick){this.hitArea(enemies,walls);this.nextTick=this.age+t.interval;}
            this.done=this.age>=t.duration;
        } else if(kind==="dash") {
            const step=t.range*Math.min(frames,Math.max(0,t.duration-(this.age-frames)))/Math.max(1,t.duration);
            moveSafely(this.caster,this.dir[0]*step,this.dir[1]*step,walls);this.caster.stop?.();
            this.done=this.age>=t.duration;
        } else if(kind==="meteor") {
            if(this.age>=t.duration && this.impactAge===null){
                this.impactAge=this.age;
                for(const orb of this.orbs){const e=orb.target;if(e.isAlive()&&distance([orb.x,orb.y],center(e))<=e.size+12)this.damage(e,e.isBoss?Math.min(6,t.damage):Math.max(t.damage,e.health??0));}
            }
            this.done=this.age>=t.duration+24;
        } else if(kind==="scorch") {
            for(const orb of this.orbs) {
                if(!orb.target?.isAlive()||orb.target.friendly) orb.target=alive(enemies).sort((a,b)=>distance(center(a),[orb.x,orb.y])-distance(center(b),[orb.x,orb.y]))[0];
                if(!orb.target)continue;
                let p=center(orb.target), a=[orb.x,orb.y];
                if(distance(a,p)<=t.radius+orb.target.size/3 && sight(walls,a,p)) {
                    orb.burn-=frames;if(orb.burn<=0){this.damage(orb.target);orb.burn=t.interval;}continue;
                }
                if(!sight(walls,a,p)&&walls?.world) {
                    const size=walls.tileSize, tile=q=>q.map(n=>Math.floor(n/size));
                    if(this.age>=orb.nextPath){orb.path=findPath(walls.world.cols,walls.world.rows,(x,y)=>walls.world.isFloor(x,y)&&!walls.gateBlocks(x,y),tile(a),tile(p),400)??[];orb.path.shift();orb.nextPath=this.age+20;}
                    if(orb.path.length){p=orb.path[0].map(n=>(n+.5)*size);if(distance(a,p)<4)orb.path.shift();}
                }
                const v=direction(a,p),step=Math.min(distance(a,p),t.speed*frames),b=[a[0]+v[0]*step,a[1]+v[1]*step];
                if(sight(walls,a,b))[orb.x,orb.y]=b;
            }
            this.done=this.age>=t.duration||!alive(enemies).length;
        } else if(kind==="wall") this.done=this.age>=t.duration;
        else if(kind==="buff"){[this.x,this.y]=center(this.caster);this.done=this.age>=t.duration;}
        else this.done=this.age>=24;
    }
    blocksShot(shot,frames) {
        if(this.t.kind!=="wall"||this.done)return false;
        const dx=shot.x-this.x,dy=shot.y-this.y;
        const side=dx*this.dir[0]+dy*this.dir[1];
        const across=dx*this.dir[1]-dy*this.dir[0];
        const next=side+(shot.dx*this.dir[0]+shot.dy*this.dir[1])*shot.speed*frames;
        return Math.abs(across)<=this.t.radius+shot.radius && (Math.abs(side)<=shot.radius+3||side*next<=0);
    }
    display() {
        const t=this.t, k=t.kind, age=this.age;
        const draw=(kind,x,y,size,frame,angle=0,alpha=255)=>sprite(kind,x,y,size*(t.visualSize??1),frame*(t.animationRate??1),angle,alpha,t.spriteBrightness??1);
        if(k==="lob") {
            if(this.impactAge===null) draw(this.spell==="flame_jar"?"jar":t.art,this.x,this.y-Math.sin(Math.PI*Math.min(1,age/t.duration))*t.arcHeight,24,age,age/8);
            else draw(this.spell==="earthquake"?"cracks":this.spell==="flame_jar"?"blast":"purple",this.x,this.y,2*t.radius*Math.min(1,(age-this.impactAge+4)/12),age-this.impactAge);
        } else if(k==="scorch"||k==="meteor") for(const orb of this.orbs){
            if(k==="scorch") draw("fireball",orb.x,orb.y,24,age);
            else {sprite("shadow",orb.x,orb.y,28,age,0,140);sprite(age<t.duration?"stone":"cracks",orb.x,orb.y-Math.max(0,t.duration-age)*2,age<t.duration?38:50,age);}
        } else if(k==="cone") {
            for(let i=0;i<5;i++){const a=this.angle+(i-2)*t.angle*Math.PI/720;for(const f of [.35,.7,1])draw("fireball",this.x+Math.cos(a)*t.range*f,this.y+Math.sin(a)*t.range*f,22+f*12,age+i,a);}
        } else if(k==="zap") {
            const d=distance(this.start,this.end??this.start);for(let i=0;i<=d;i+=12)draw("electric",this.start[0]+this.dir[0]*i,this.start[1]+this.dir[1]*i,24,age,this.angle);
        } else if(k==="chain") draw("electric",this.x,this.y,28,age,this.angle);
        else if(k==="wall") for(let i=-t.radius;i<=t.radius;i+=20)draw("barrier",this.x-this.dir[1]*i,this.y+this.dir[0]*i,26,age,this.angle);
        else if(k==="blink"){sprite("smoke",...this.start,38,age);sprite("smoke",...(this.end??this.start),38,age);}
        else if(k==="dash") draw("smoke",...center(this.caster),32,age);
        else if(k==="area") draw(this.spell==="ground_rupture"?"cracks":"purple",this.x,this.y,t.radius*2*Math.min(1,(age+4)/12),age);
        else if(k==="tornado")draw("tornado",this.x,this.y,t.radius*2,age,this.angle/4);
        else if(k==="buff"&&this.spell==="invisibility") {if(age<20)draw("smoke",this.x,this.y,44,age);}
        else draw(t.art,this.x,this.y,t.radius?2*t.radius:48,age,0,k==="buff"?100:220);
    }
    getLights(){return this.done?[]:[{x:this.x,y:this.y,radius:45*(this.t.lightScale??1),color:[.4,.35,.6].map(c=>c*(this.t.effectBrightness??1))}];}
}

export function drawMagicSprite(kind,x,y,size,age,angle=0,alpha=255){sprite(kind,x,y,size,age,angle,alpha);}
