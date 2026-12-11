import { drawArt } from "../rendering/spriteArt.js";
import { gameSettings } from "../config/gameSettings.js";

gameSettings.define("Drops & objects.campRange", "Cooking pot interaction range", 32, 10, 100, 1);
gameSettings.define("Drops & objects.campSize", "Cooking pot visual size", 40, 15, 80, 1);

export const V12_ART = ["boss-closed", "boss-open", "stairs-down", "stairs-up", "pot-full", "pot-empty", "skull",
    ...["goblin","skeleton","bat","slime"].flatMap(t=>[t+"-banner",t+"-tent"]), "ad-0", "ad-1", "ad-2", "ad-3", "ad-4", "ad-cursor"].map(s=>"v12/"+s+".png");

export class SpecialRooms {
    constructor(world, tileSize, type) {
        this.world=world; this.t=tileSize; this.type=type;
        this.camp=world.rooms.find(r=>r.category==="Abandoned camp");
        this.exit=world.rooms.find(r=>r.category==="Dungeon exit");
        this.used=false; this.unlocked=false;
        const approach = world.rooms.find(r=>r.category==="Boss entrance");
        const boss = world.rooms.find(r=>r.category==="Miniboss");
        const route = world.corridors.find(c=>c.from===approach?.id && c.to===boss?.id);
        this.bossApproach = new Set((route?.cells ?? []).map(([x,y])=>y*world.cols+x));
    }
    warningAt(player) {
        if (this.unlocked) return null;
        const box=player.getHitbox();
        const x=Math.floor((box.x+box.w/2)/this.t), y=Math.floor((box.y+box.h/2)/this.t);
        return this.bossApproach.has(y*this.world.cols+x) ? "Warning: A miniboss lies ahead." : null;
    }
    center(room) { return [(room.x+room.focus[0]+.5)*this.t,(room.y+room.focus[1]+.5)*this.t]; }
    near(player,x,y,distance) { return Math.hypot(player.x+player.size/2-x,player.y+player.size/2-y)<=distance; }
    canHeal(player) { return this.camp && !this.used && this.near(player,...this.center(this.camp),gameSettings.get("Drops & objects.campRange")); }
    heal(player) {
        if (!this.canHeal(player)) return false;
        player.stats.heal(player.stats.maxHealth); this.used=true; return true;
    }
    exitAt(player) {
        if (!this.exit || !this.unlocked) return null;
        const [x,y]=this.center(this.exit);
        if (this.near(player,x,y,18)) return "town";
        return null;
    }
    display(visible) {
        if(this.camp){
            const [x,y]=this.center(this.camp),s=gameSettings.get("Drops & objects.campSize");
            if(visible(x-100,y-100,200,200)) {
                drawArt(`v12/${this.type}-tent.png`,0,0,1,1,x-70,y-60,55,45);
                drawArt(`v12/${this.type}-banner.png`,0,0,1,1,x+32,y-63,24,36);
                drawArt(`v12/pot-${this.used?"empty":"full"}.png`,0,0,1,1,x-s/2,y-s*.75,s,s);
            }
        }
        if(this.exit){
            const [x,y]=this.center(this.exit),t=this.t;
            if(visible(x-100,y-100,200,200)){
                drawArt("v12/stairs-up.png",0,0,1,1,x-t,y-t,t*2,t*2);
            }
        }
    }
}
