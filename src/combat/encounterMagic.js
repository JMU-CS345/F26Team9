import { buff, center, moveSafely, drawMagicSprite } from "./expandedEffects.js";
import { itemSetting } from "./itemEffects.js";
import { DIRECTION_VECTORS } from "./spellEffects.js";

const distance=(a,b)=>Math.hypot(a.x+a.size/2-b.x-b.size/2,a.y+a.size/2-b.y-b.size/2);
const nearest=(enemy,targets)=>targets.filter(e=>e!==enemy&&e.isAlive()).sort((a,b)=>distance(enemy,a)-distance(enemy,b))[0];
const hats={goblin_crown:"goblin",bat_hat:"bat",skull_cap:"skeleton",slime_head:"slime"};

// Pacified enemies still occupy their encounter and can be killed normally.
export function specialEnemyState(enemy,player,world,walls,enemies,frames,bossRoom,projectiles) {
    enemy.pacified=!bossRoom&&!enemy.isBoss&&hats[player.equippedHat]===enemy.type;
    if(enemy.friendly){
        enemy.friendlyFrames-=frames;
        if(enemy.friendlyFrames<=0){enemy.friendly=false;enemy.friendlyFrames=0;}
        else {
            enemy.dodgeTimer=Math.max(0,(enemy.dodgeTimer??0)-frames);
            if(enemy.dodgeTimer===0){
                enemy.dodgeTimer=20;
                const [x,y]=center(enemy);
                const threat=projectiles.find(s=>!s.friendly&&!s.done&&Math.hypot(s.x-x,s.y-y)<60&&((x-s.x)*s.dx+(y-s.y)*s.dy)>0);
                if(threat&&Math.random()<enemy.friendlyDodge){
                    const sign=Math.random()<.5?-1:1;
                    moveSafely(enemy,-threat.dy*sign*24,threat.dx*sign*24,walls,true);
                }
            }
        }
    }
    if(enemy.pacified){
        enemy.swoopFrames=enemy.rushFrames=0;enemy.burst=null;
        if(enemy.type==="bat"||enemy.type==="slime")enemy.updateWander(world,walls.tileSize,walls,enemies,frames);
        else enemy.isMoving=false;
        return true;
    }
    if(enemy.stunFrames>0){enemy.stunFrames-=frames;enemy.isMoving=false;return true;}
    if(enemy.fearFrames>0){
        enemy.fearFrames-=frames;enemy.burst=null;enemy.swoopFrames=enemy.rushFrames=0;
        const [x,y]=center(enemy),[px,py]=center(player),d=Math.hypot(x-px,y-py)||1;
        moveSafely(enemy,(x-px)/d*enemy.fearSpeed*frames,(y-py)/d*enemy.fearSpeed*frames,walls,true);
        return true;
    }
    if(buff(player,"invisibility")&&!enemy.friendly&&!enemy.isBoss&&!enemies.some(e=>e.friendly&&e.isAlive())) {
        enemy.swoopFrames=enemy.rushFrames=0;enemy.burst=null;
        enemy.updateWander(world,walls.tileSize,walls,enemies,frames);return true;
    }
    return false;
}

export function selectEnemyTarget(enemy,player,enemies,frames) {
    const hostiles=enemies.filter(e=>!e.friendly);
    if(enemy.friendly)return nearest(enemy,hostiles);
    enemy.targetTimer=Math.max(0,(enemy.targetTimer??0)-frames);
    if(!enemy.targetTimer||enemy.alternateTarget&&!enemy.alternateTarget.isAlive()){
        enemy.targetTimer=90;enemy.alternateTarget=null;
        const allies=enemies.filter(e=>e.friendly&&e.isAlive());
        if(allies.length&&(buff(player,"invisibility")||Math.random()<(allies[0].friendlyTargeting??.35)))enemy.alternateTarget=nearest(enemy,allies);
        else if(!enemy.isBoss&&player.gearConfusion>0&&Math.random()<player.gearConfusion)enemy.alternateTarget=nearest(enemy,hostiles);
    }
    if(enemy.alternateTarget?.isAlive())return enemy.alternateTarget;
    if(buff(player,"invisibility"))return nearest(enemy,enemies.filter(e=>e.friendly));
    return player;
}

export function redirectShot(shot,player,allEffects,frames,view=null) {
    if(shot.done||shot.friendly)return;
    if(allEffects.some(e=>e.blocksShot?.(shot,frames))){shot.done=true;return;}
    const [x,y]=center(player), dx=shot.x-x,dy=shot.y-y,d=Math.hypot(dx,dy)||1;
    const gravity=buff(player,"gravity_field");
    const visible=!view||(shot.x>=view.left&&shot.x<=view.right&&shot.y>=view.top&&shot.y<=view.bottom);
    if((player.repelShots&&visible)||(gravity&&d<=gravity.radius&&dx*shot.dx+dy*shot.dy<0)){
        shot.dx=dx/d;shot.dy=dy/d;shot.deflected=true;
        if(shot.vx!==undefined){shot.vx=shot.dx*shot.speed;shot.vy=shot.dy*shot.speed;}
    }
}

export function updateTrinity(player,inventory,spellCaster,enemies,frames,walls) {
    if(!inventory.isEquipped("trinity_orb")){player.trinity=null;return;}
    player.trinity??={age:0,next:0,index:0};const t=player.trinity;t.age+=frames;
    if(t.age<t.next)return;
    const [px,py]=center(player),radius=itemSetting("trinity_orb","radius");
    const angle=t.age*.025+t.index*Math.PI*2/3,x=px+Math.cos(angle)*radius,y=py+Math.sin(angle)*radius;
    const target=enemies.filter(e=>e.isAlive()&&!e.friendly&&Math.hypot(...center(e).map((n,i)=>n-[x,y][i]))<=itemSetting("trinity_orb","range"))
        .sort((a,b)=>distance(a,player)-distance(b,player))[0];
    if(!target){t.next=t.age+15;return;}
    const [tx,ty]=center(target),d=Math.hypot(tx-x,ty-y)||1,dir=[(tx-x)/d,(ty-y)/d];
    if(walls.castRay(x,y,dir,d)<d-1){t.next=t.age+15;return;}
    const shot=spellCaster.freeProjectile(["fire_bolt","mind_spike","stone_shot"][t.index],x,y,dir,player,itemSetting("trinity_orb"));
    if(shot){shot.spell="trinity_orb";spellCaster.effects.push(shot);}
    t.index=(t.index+1)%3;t.next=t.age+itemSetting("trinity_orb","interval");
}

export function drawEquipmentEffects(player,inventory,walls) {
    const [x,y]=center(player);
    if(player.trinity)for(let i=0;i<3;i++){
        const a=player.trinity.age*.025+i*Math.PI*2/3,r=itemSetting("trinity_orb","radius");
        drawMagicSprite(["fireball","mind","stone"][i],x+Math.cos(a)*r,y+Math.sin(a)*r,18,player.trinity.age);
    }
    if(inventory.isEquipped("golden_carrot")){
        const dir=DIRECTION_VECTORS[player.direction]??[0,1],range=walls.castRay(x,y,dir,220);
        for(let d=20;d<range;d+=12)drawMagicSprite("aimDot",x+d*dir[0],y+d*dir[1],5,0);
    }
}
