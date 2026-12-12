// Public enemy API; implementation is separated by responsibility.
export { Enemy } from "./enemyActor.js";
export { ENEMY_REGISTRY, ENEMY_TYPES, registerEnemy } from "./enemyRegistry.js";
export { ENEMY_SPRITE_PATH, ENEMY_ITEM_PATH, createEnemySprites, createEnemyItemSprites } from "./enemySprites.js";
export { spawnEnemies } from "./enemySpawn.js";
