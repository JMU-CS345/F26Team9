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
        const kind=owner.type==='slime' ? 'slime' : 'bone';
        super(x,y,Math.cos(angle),Math.sin(angle),kind,options.damage,options);
        this.owner=owner; this.roomId=owner.roomId; this.row=owner.artRow;
        this.homing=options.homing||0; this.turnTime=0;
    }
    update(time,walls,world,tileSize,player) {
        if(!this.owner.isAlive()) {this.done=true;return;}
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
        super.update(time,walls,world,tileSize,player);
        if(this.done){this.impactFrames=8;this.done=false;}
        else if(this.bounces>oldBounces){this.splashFrames=8;this.splashX=this.x;this.splashY=this.y;}
    }
    display() {
        if(this.done)return;
        if(this.impactFrames>0){bossEffect(this.row,7,this.x,this.y,this.size*1.5,this.size*1.5,Math.round(255*this.impactFrames/8));return;}
        if(this.splashFrames>0)bossEffect(this.row,7,this.splashX,this.splashY,this.size*1.3,this.size*1.3,Math.round(200*this.splashFrames/8));
        push();translate(this.x,this.y);
        if(this.row===0) rotate(this.frame*0.15);
        else if(this.row===1 || this.row===3) rotate(Math.atan2(this.dy,this.dx));
        bossEffect(this.row,this.homing?1:0,0,0,this.size,this.size,255,this.brightness);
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
