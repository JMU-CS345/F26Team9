import { EnemyProjectile } from './enemyProjectile.js';
import { EnemyBomb } from './enemyBomb.js';
import { drawArt } from '../rendering/spriteArt.js';
import { shakeScreenAt } from '../rendering/camera.js';

export const BOSS_EFFECTS = 'bosses/effects.png';
export const BOSS_BLAST = 'bosses/blast.png';
export const BOSS_FIRE = 'bosses/fire.png';
export function bossEffect(row, col, x, y, w, h=w, alpha=255, brightness=1) {
    drawArt(BOSS_EFFECTS,col,row,8,4,x-w/2,y-h/2,w,h,alpha,null,brightness);
}
export class BossShot extends EnemyProjectile {
    constructor(owner,x,y,angle,options) {
        const kind=options.bounces>0 ? 'slime' : 'bone';
        super(x,y,Math.cos(angle),Math.sin(angle),kind,options.damage,options);
        this.owner=owner; this.roomId=owner.roomId; this.row=options.artRow??owner.artRow; this.milestoneRow=options.milestoneRow??owner.milestoneRow;
        this.homing=options.homing||0; this.turnTime=0;
    }
    update(time,walls,world,tileSize,player,enemies=[],onDefeat=null) {
        if(this.done||!this.owner.isAlive()) {this.done=true;return;}
        if(this.impactFrames>0) {
            this.impactFrames=Math.max(0,this.impactFrames-time);
            this.done=this.impactFrames===0;
            return;
        }
        this.splashFrames=Math.max(0,(this.splashFrames??0)-time);
        if(this.homing && !this.deflected && !this.done && player?.stats?.isAlive()) {
            this.turnTime-=time;
            if(this.turnTime<=0) {
                const target=Math.atan2(player.y+player.size/2-this.y,player.x+player.size/2-this.x);
                const a=Math.atan2(this.dy,this.dx), delta=Math.atan2(Math.sin(target-a),Math.cos(target-a));
                const next=a+Math.max(-this.homing*6,Math.min(this.homing*6,delta));
                this.dx=Math.cos(next);this.dy=Math.sin(next);this.turnTime=6;
            }
        }
        const oldBounces=this.bounces;
        super.update(time,walls,world,tileSize,player,enemies,onDefeat);
        if(this.done){this.impactFrames=8;this.done=false;}
        else if(this.bounces>oldBounces){this.splashFrames=8;this.splashX=this.x;this.splashY=this.y;}
    }
    display() {
        if(this.done)return;
        if(this.impactFrames>0){const draw=this.milestoneRow===undefined?bossEffect:milestoneEffect;draw(this.milestoneRow??this.row,7,this.x,this.y,this.size*1.5,this.size*1.5,Math.round(255*this.impactFrames/8));return;}
        if(this.splashFrames>0)bossEffect(this.row,7,this.splashX,this.splashY,this.size*1.3,this.size*1.3,Math.round(200*this.splashFrames/8));
        push();translate(this.x,this.y);
        if(this.milestoneRow!==undefined){
            rotate(Math.atan2(this.dy,this.dx)+Math.PI/4);
            milestoneEffect(this.milestoneRow,this.homing?1:0,0,0,this.size);
        }else{
            if(this.row===0||this.row===1) rotate(Math.atan2(this.dy,this.dx)+Math.PI/4);
            else if(this.row===3) rotate(Math.atan2(this.dy,this.dx));
            bossEffect(this.row,this.homing?1:0,0,0,this.size,this.size,255,this.brightness);
        }
        pop();
    }
}
export class BossBomb extends EnemyBomb {
    constructor(owner,x,y,options) {
        super(x,y,options.damage,options); this.owner=owner;this.roomId=owner.roomId;
        this.startX=options.startX??x;this.startY=options.startY??y;
        this.flight=options.flight??0;this.rolling=Boolean(options.rolling);
        this.shakeStrength=6;
    }
    update(time,player,walls,world,tileSize) {
        if(!this.owner.isAlive()){this.done=true;return;}
        if(player && world.roomIds && world.roomIds.get(Math.floor((player.x+player.size/2)/tileSize),Math.floor((player.y+player.size/2)/tileSize))!==this.roomId) player=null;
        super.update(time,player,walls,world,tileSize);
    }
    displayFire() {
        if(this.done||!this.fireFrames)return;
        // Clip the PNG to the collision-sampled fire boundary, including pillars.
        const ctx=drawingContext;ctx.save();ctx.beginPath();
        for(let i=0;i<(this.fireBoundary?.length??0);i++) {
            const a=i*Math.PI/16,r=this.fireBoundary[i],x=this.x+Math.cos(a)*r,y=this.y+Math.sin(a)*r;
            if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
        }
        ctx.closePath();ctx.clip();
        const size=this.fireRadius*2,frame=Math.floor((this.fireDuration-this.fireFrames)/10)%2;
        drawArt(BOSS_FIRE,frame,0,2,1,this.x-size/2,this.y-size/2,size,size);ctx.restore();
    }
    display() {
        if(this.done)return;
        if(this.exploding) {
            if(this.explosionFrames>0){
                const frame=Math.min(2,Math.floor((24-this.explosionFrames)/8)),size=this.radius*2;
                drawArt(BOSS_BLAST,frame,0,3,1,this.x-size/2,this.y-size/2,size,size,255,null,this.brightness);
            }
            return;
        }
        bossEffect(1,2,this.x,this.y,this.radius*2,this.radius*2,180);
        const elapsed=this.initialFuse-this.fuse, t=this.flight?Math.min(1,elapsed/this.flight):1;
        const x=this.startX+(this.x-this.startX)*t,y=this.startY+(this.y-this.startY)*t- (this.rolling?0:Math.sin(t*Math.PI)*22);
        bossEffect(1,4,x,y,this.size,this.size,Math.floor(elapsed/8)%2?255:190,this.brightness);
    }
}

// All visuals are frames from the compact PNG atlas, not canvas shapes.
export const MILESTONE_EFFECTS = 'bosses/milestone-effects.png';
export function milestoneEffect(row,col,x,y,w,h=w,alpha=255) {
    drawArt(MILESTONE_EFFECTS,col,row,8,5,x-w/2,y-h/2,w,h,alpha);
}

/** A room-local telegraphed hazard, updated in the existing hostile-object loop. */
export class BossHazard {
    constructor(owner, x, y, options = {}) {
        this.owner=owner; this.roomId=owner.roomId; this.x=x; this.y=y;
        this.row=options.row??4; this.radius=options.radius??24; this.size=this.radius*2;
        this.warning=options.warning??45; this.duration=options.duration??24;
        this.age=0; this.damage=options.damage??owner.damage; this.done=false;
        this.angle=options.angle??0; this.length=options.length??0;
        this.pull=options.pull??0; this.kind=options.kind??'burst'; this.hit=false;
        this.fireFrames=0; this.fireRadius=this.radius;
        this.solid=Boolean(options.solid);this.occupants=options.occupants??[];this.built=false;
    }
    update(time,player,walls,world,tileSize) {
        if(this.done||!this.owner.isAlive()){this.dispose();return;}
        this.age+=time;
        if(this.age>=this.warning+this.duration){this.dispose();return;}
        if(this.age<this.warning||!player?.stats?.isAlive())return;
        if(this.solid&&!this.built){
            this.built=true;
            const col=Math.floor(this.x/tileSize),row=Math.floor(this.y/tileSize);
            const box={x:col*tileSize,y:row*tileSize,w:tileSize,h:tileSize};
            const occupied=[player,...this.occupants.filter(e=>e.isAlive())].some(e=>e.x<box.x+box.w&&e.x+e.size>box.x&&e.y<box.y+box.h&&e.y+e.size>box.y);
            // Never trap a player or enemy inside a newly constructed wall.
            if(!occupied&&world.isFloor(col,row)&&!walls.overlaps(box)){
                this.gate={tiles:[[col,row]],closed:true,dynamic:true};this.collider=walls;walls.addGate(this.gate);
            }
        }
        const px=player.x+player.size/2,py=player.y+player.size/2;
        if(world.roomIds&&world.roomIds.get(Math.floor(px/tileSize),Math.floor(py/tileSize))!==this.roomId)return;
        const dx=px-this.x,dy=py-this.y,dist=Math.hypot(dx,dy);
        const along=dx*Math.cos(this.angle)+dy*Math.sin(this.angle);
        const side=Math.abs(-dx*Math.sin(this.angle)+dy*Math.cos(this.angle));
        const pr=player.combatRadius??player.size*.35;
        const inside=this.length?along>=-pr&&along<=this.length+pr&&side<=this.radius+pr:dist<=this.radius+pr;
        if(!inside||dist>0&&walls.castRay(this.x,this.y,[dx/dist,dy/dist],dist)<dist-2)return;
        if(this.pull&&dist>8)player.applyKnockback?.(-dx/dist,-dy/dist,this.pull*time,0,1,0);
        // A vortex pulls first, then damages once on collapse; other hazards hit once on contact.
        if(!this.hit&&(!this.pull||this.age>=this.warning+this.duration-12)){
            player.takeDamage(this.damage);this.hit=true;
        }
    }
    display() {
        if(this.done)return;
        const active=this.age>=this.warning;
        const frame=active?Math.min(2,Math.floor((this.age-this.warning)/6)):0;
        const col=active?(this.kind==='pillar'?4+frame%2:5+frame%2):2;
        if(this.length){
            push();translate(this.x,this.y);rotate(this.angle);
            for(let d=0;d<this.length;d+=24){const w=Math.min(24,this.length-d);milestoneEffect(this.row,active?3:2,d+w/2,0,w,this.radius*2,active?255:155);}
            pop();
        }else if(active&&this.kind==='clone'){drawArt('bosses/void.png',2,0,5,1,this.x-this.radius,this.y-this.radius,this.size,this.size,180);}
        else milestoneEffect(this.row,col,this.x,this.y,this.size,this.size,active?255:150);
    }
    displayFire() {}
    dispose(){this.done=true;if(this.gate){this.collider.removeGate(this.gate);this.gate=null;}}
}
